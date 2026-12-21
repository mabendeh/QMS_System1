import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BackToPatterns, PatternVerseList } from "@/components/patterns/VerseList";
import { Card, Container } from "@/components/ui";
import { countArgs } from "@/lib/format";
import { getPlans } from "@/lib/billing/entitlements";
import { getRefrain } from "@/lib/quran/patterns";

type Props = PageProps<"/[locale]/patterns/refrain/[id]">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "patterns" });
  return { title: t("refrainTitle") };
}

export default async function RefrainPage({ params }: Props) {
  const { locale: loc, id } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const refrain = await getRefrain(decodeURIComponent(id));
  if (!refrain) notFound();
  const t = await getTranslations("patterns");
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";

  return (
    <Container className="py-10">
      <BackToPatterns />
      <h1 className="mt-3 font-display text-3xl text-emerald-950">{t("refrainTitle")}</h1>
      <p className="quran mt-4 text-3xl text-emerald-900" lang="ar">{refrain.text}</p>
      <p className="mt-3 text-sm text-ink-soft">
        {t("times", countArgs(locale, refrain.count))} · {t("surahs", countArgs(locale, refrain.surahs))}
      </p>
      <p className="mt-1 max-w-3xl text-ink-soft">{t("refrainLead")}</p>
      <Card className="mt-6">
        <h2 className="font-display text-lg text-emerald-900">{t("occurrences")}</h2>
        {/* A refrain's occurrences are the same verse repeated, so the list is not plan-limited. */}
        <PatternVerseList keys={refrain.verses} locale={locale} limit={null} upgradePlan={researcher} />
      </Card>
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
