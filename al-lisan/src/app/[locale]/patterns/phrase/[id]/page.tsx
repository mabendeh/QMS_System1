import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BackToPatterns, PatternVerseList } from "@/components/patterns/VerseList";
import { Card, Container } from "@/components/ui";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { countArgs } from "@/lib/format";
import { getPhrase } from "@/lib/quran/patterns";
import { getCurrentUser } from "@/lib/supabase/server";

type Props = PageProps<"/[locale]/patterns/phrase/[id]">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "patterns" });
  return { title: t("phraseTitle") };
}

export default async function PhrasePage({ params }: Props) {
  const { locale: loc, id } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const phrase = await getPhrase(decodeURIComponent(id));
  if (!phrase) notFound();
  const t = await getTranslations("patterns");
  const user = await getCurrentUser();
  const plan = await getUserPlan(user?.id);
  const researcher = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";

  return (
    <Container className="py-10">
      <BackToPatterns />
      <h1 className="mt-3 font-display text-3xl text-emerald-950">{t("phraseTitle")}</h1>
      <p className="quran mt-4 text-3xl text-emerald-900" lang="ar">{phrase.text}</p>
      <p className="mt-3 text-sm text-ink-soft">
        {t("times", countArgs(locale, phrase.count))} · {t("verses", countArgs(locale, phrase.verses.length))}
      </p>
      <p className="mt-1 max-w-3xl text-ink-soft">{t("phraseLead")}</p>
      <Card className="mt-6">
        <h2 className="font-display text-lg text-emerald-900">{t("occurrences")}</h2>
        <PatternVerseList keys={phrase.verses} locale={locale} limit={plan.entitlements.rootOccurrences} upgradePlan={researcher} />
      </Card>
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
