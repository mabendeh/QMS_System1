import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container, LockedNotice, Notice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { countArgs, formatNumber, verseHref } from "@/lib/format";
import { getParticle, getSurahs, resolveLocations } from "@/lib/quran/data";
import { particleLabel } from "@/lib/quran/morphology";
import { getCurrentUser } from "@/lib/supabase/server";

type Props = PageProps<"/[locale]/particles/[pos]/[lemma]">;

export async function generateMetadata({ params }: Props) {
  const { pos, lemma } = await params;
  return { title: `${decodeURIComponent(lemma)} · ${decodeURIComponent(pos)}` };
}

export default async function ParticlePage({ params }: Props) {
  const { locale: loc, pos: posParam, lemma: lemmaParam } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const pos = decodeURIComponent(posParam);
  const lemma = decodeURIComponent(lemmaParam);
  const entry = await getParticle(pos, lemma);
  if (!entry) notFound();

  const t = await getTranslations("particles");
  const tv = await getTranslations("verse.analysis");
  const user = await getCurrentUser();
  const plan = await getUserPlan(user?.id);
  const limit = plan.entitlements.rootOccurrences; // same occurrence-list entitlement as roots
  const locs = limit === null ? entry.locs : entry.locs.slice(0, limit);
  const occ = await resolveLocations(locs);
  const surahs = await getSurahs();
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";
  const forms = Object.entries(entry.forms).sort((a, b) => b[1] - a[1]);
  const label = particleLabel(pos);

  return (
    <Container className="py-10">
      <p className="text-sm">
        <Link href="/particles" className="text-emerald-700 underline underline-offset-4">{t("title")}</Link>
      </p>
      <h1 className="mt-2 flex flex-wrap items-baseline gap-3">
        <span className="quran text-5xl text-emerald-950" lang="ar">{entry.lemma}</span>
        <span className="font-display text-2xl text-emerald-800">{label[locale]}</span>
        <span className="font-mono text-xs text-ink-soft" dir="ltr">{pos}</span>
      </h1>
      <p className="mt-1 text-sm text-ink-soft">{t("uses", countArgs(locale, entry.count))}</p>
      {entry.lemmaFromForm ? <div className="mt-4"><Notice>{t("noLemma")}</Notice></div> : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card>
          <h2 className="font-display text-lg text-emerald-900">{t("forms")}</h2>
          <ul className="mt-3 space-y-1.5">
            {forms.map(([form, count]) => (
              <li key={form} className="flex items-center justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0">
                <span className="quran text-2xl leading-normal" lang="ar">{form}</span>
                <span className="text-sm text-ink-soft tabular-nums">{formatNumber(locale, count)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-display text-lg text-emerald-900">{t("occurrences")}</h2>
          <ul className="mt-3 divide-y divide-line/70" data-testid="particle-occurrences">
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
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
