import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container, LockedNotice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { countArgs, formatNumber, verseHref } from "@/lib/format";
import { getRoot, getSurahs, resolveLocations } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";
import { getRootFamily } from "@/lib/quran/root-family";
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
  const family = (await getRootFamily(root))!;
  const n = (x: number) => formatNumber(locale, x);
  const sname = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">
        {t("title")}
        <span className="ar-inline ms-2 text-emerald-800" lang="ar">{spacedRoot(root)}</span>
      </h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <p className="mt-1 text-sm text-ink-soft">{tv("occurrencesCount", countArgs(locale, entry.count))}</p>

      <div className="mt-5 flex flex-wrap gap-2 text-sm" data-testid="root-stats">
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("inSurahs", { n: n(family.surahs) })}</span>
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("meccan")} <span dir="ltr">{n(family.meccan)}</span> · {t("medinan")} <span dir="ltr">{n(family.medinan)}</span></span>
        <Link href={{ pathname: "/concordance", query: { q: root, by: "root" } }} className="rounded-full bg-emerald-900 px-3 py-1 text-ivory hover:bg-emerald-800" data-testid="root-concordance">{t("openConcordance")}</Link>
      </div>
      <p className="mt-3 text-sm text-ink-soft">
        {t("topSurahs")}:{" "}
        {family.topSurahs.map((x, i) => (
          <span key={x.s}>
            {i ? "، " : ""}
            <Link href={{ pathname: "/concordance", query: { q: root, by: "root", from: String(x.s), to: String(x.s) } }} className="text-emerald-800 hover:underline">{sname(x.s)}</Link> <span dir="ltr" className="tabular-nums">({n(x.n)})</span>
          </span>
        ))}
      </p>

      <div className="mt-8 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="min-w-0">
          <h2 className="font-display text-lg text-emerald-900">{t("family")}</h2>
          <p className="mt-1 text-xs text-ink-soft">{t("familyNote")}</p>
          <div className="mt-4 space-y-5" data-testid="root-family">
            {family.groups.map((g) => (
              <section key={`${g.cls}${g.vf ?? ""}`}>
                <h3 className="flex items-baseline justify-between gap-2 border-b border-line pb-1 text-sm font-semibold text-emerald-900">
                  <span>
                    {t(`cls.${g.cls}`)}
                    {g.pattern ? <span className="ms-2 font-normal text-ink-soft"><span className="quran text-base" lang="ar">{g.pattern}</span> <span dir="ltr">({g.roman})</span></span> : null}
                  </span>
                  <span className="tabular-nums text-ink-soft" dir="ltr">{n(g.count)}</span>
                </h3>
                <ul className="mt-2 space-y-2">
                  {g.lemmas.map((l) => (
                    <li key={l.lemma}>
                      <div className="flex items-baseline justify-between gap-3">
                        <Link href={{ pathname: "/concordance", query: { q: l.lemma, by: "lemma" } }} className="quran text-2xl leading-normal text-emerald-950 hover:underline" lang="ar">{l.lemma}</Link>
                        <span className="text-sm text-ink-soft tabular-nums" dir="ltr">{n(l.count)}</span>
                      </div>
                      <p className="text-sm text-ink-soft" lang="ar">
                        {l.forms.map((f) => `${f.text}${f.count > 1 ? ` (${n(f.count)})` : ""}`).join("، ")}
                      </p>
                      {l.passive ? <p className="text-xs text-ink-soft">{t("passive", { n: n(l.passive) })}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Card>
        <Card className="min-w-0">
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
