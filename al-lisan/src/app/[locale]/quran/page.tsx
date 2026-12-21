import { getTranslations, setRequestLocale } from "next-intl/server";
import { SurahList } from "@/components/reader/SurahList";
import { Container } from "@/components/ui";
import { getSurahs } from "@/lib/quran/data";

export async function generateMetadata({ params }: PageProps<"/[locale]/quran">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reader" });
  return { title: t("title") };
}

export default async function QuranIndex({ params }: PageProps<"/[locale]/quran">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("reader");
  const surahs = await getSurahs();
  return (
    <Container className="py-12">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 mb-6 max-w-2xl text-ink-soft">{t("lead")}</p>
      <SurahList surahs={surahs} />
    </Container>
  );
}
