import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BackToPatterns, PatternVerseList } from "@/components/patterns/VerseList";
import { Card, Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { formatNumber, rootHref } from "@/lib/format";
import { spacedRoot } from "@/lib/quran/morphology";
import { getPairVerses, getRootPair } from "@/lib/quran/patterns";
import { getCurrentUser } from "@/lib/supabase/server";

type Props = PageProps<"/[locale]/patterns/pair/[id]">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "patterns" });
  return { title: t("pairTitle") };
}

export default async function PairPage({ params }: Props) {
  const { locale: loc, id } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const pair = await getRootPair(decodeURIComponent(id));
  if (!pair) notFound();
  const t = await getTranslations("patterns");
  const user = await getCurrentUser();
  const plan = await getUserPlan(user?.id);
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";
  const keys = await getPairVerses(pair);

  return (
    <Container className="py-10">
      <BackToPatterns />
      <h1 className="mt-3 font-display text-3xl text-emerald-950">{t("pairTitle")}</h1>
      <p className="mt-4 text-3xl text-emerald-900" lang="ar" dir="rtl">
        <Link href={rootHref(pair.a)} className="ar-inline underline decoration-gold-soft underline-offset-8">{spacedRoot(pair.a)}</Link>
        <span className="mx-3 text-ink-soft">+</span>
        <Link href={rootHref(pair.b)} className="ar-inline underline decoration-gold-soft underline-offset-8">{spacedRoot(pair.b)}</Link>
      </p>
      <p className="mt-3 text-sm text-ink-soft" data-testid="pair-stats">
        {t("pairStats", {
          shared: formatNumber(locale, pair.count),
          a: spacedRoot(pair.a),
          b: spacedRoot(pair.b),
          countA: formatNumber(locale, pair.countA),
          countB: formatNumber(locale, pair.countB),
        })}
      </p>
      <p className="mt-1 max-w-3xl text-ink-soft">{t("pairLead")}</p>
      <Card className="mt-6">
        <h2 className="font-display text-lg text-emerald-900">{t("occurrences")}</h2>
        <PatternVerseList keys={keys} locale={locale} limit={plan.entitlements.rootOccurrences} upgradePlan={researcher} />
      </Card>
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
