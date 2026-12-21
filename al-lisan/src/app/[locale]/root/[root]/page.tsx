import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container, LockedNotice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { countArgs, formatNumber, verseHref } from "@/lib/format";
import { getRoot, getSurahs, resolveLocations } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";
import { getCurrentUser } from "@/lib/supabase/server";

type Props = PageProps<"/[locale]/root/[root]">;

export async function generateMetadata({ params }: Props) {
  const { root } = await params;
  return { title: spacedRoot(decodeURIComponent(root)) };
}

export default async function RootPage({ params }: Props) {
  const { locale: loc, root: rootParam } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const root = decodeURIComponent(rootParam);
  const entry = await getRoot(root);
  if (!entry) notFound();
  const t = await getTranslations("root");
  const tv = await getTranslations("verse.analysis");

  const user = await getCurrentUser();
  const plan = await getUserPlan(user?.id);
  const limit = plan.entitlements.rootOccurrences;
  const locs = limit === null ? entry.locs : entry.locs.slice(0, limit);
  const occ = await resolveLocations(locs);
  const surahs = await getSurahs();
  const lemmas = Object.entries(entry.lemmas).sort((a, b) => b[1] - a[1]);
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">
        {t("title")}
        <span className="ar-inline ms-2 text-emerald-800" lang="ar">{spacedRoot(root)}</span>
      </h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <p className="mt-1 text-sm text-ink-soft">{tv("occurrencesCount", countArgs(locale, entry.count))}</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card>
          <h2 className="font-display text-lg text-emerald-900">{t("lemmas")}</h2>
          <ul className="mt-3 space-y-1.5">
            {lemmas.map(([lemma, count]) => (
              <li key={lemma} className="flex items-center justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0">
                <span className="quran text-2xl leading-normal" lang="ar">{lemma}</span>
                <span className="text-sm text-ink-soft tabular-nums">{formatNumber(locale, count)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-display text-lg text-emerald-900">{t("occurrences")}</h2>
          <ul className="mt-3 divide-y divide-line/70" data-testid="root-occurrences">
            {occ.map((o) => {
              const [s, a, w] = o.location.split(":").map(Number);
              return (
                <li key={o.location} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={verseHref(s, a, w)} className="text-sm text-emerald-700 underline underline-offset-4">
                      {locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration} <span dir="ltr">{s}:{a}</span>
                    </Link>
                    <span className="quran text-2xl text-emerald-900" lang="ar">{o.word.text}</span>
                  </div>
                  <p className="quran mt-1 text-lg text-ink-soft" lang="ar">{o.verseText}</p>
                </li>
              );
            })}
          </ul>
          {limit !== null && entry.locs.length > limit ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-ink-soft">{tv("showingFirst", { shown: formatNumber(locale, limit), total: formatNumber(locale, entry.locs.length) })}</p>
              <LockedNotice plan={researcher} />
            </div>
          ) : null}
        </Card>
      </div>
    </Container>
  );
}
