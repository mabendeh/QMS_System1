import { redirect } from "@/i18n/navigation";

/** /quran/surahs is the surah explorer, which lives at /study. */
export default async function SurahsPage({ params }: PageProps<"/[locale]/quran/surahs">) {
  const { locale } = await params;
  redirect({ href: "/study", locale });
}
