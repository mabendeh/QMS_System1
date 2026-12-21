import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReaderControls } from "@/components/reader/ReaderControls";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { getSurah, getVerse, getVerses } from "@/lib/quran/data";

export async function generateMetadata({ params }: PageProps<"/[locale]/quran/[surah]">) {
  const { locale, surah } = await params;
  const meta = await getSurah(Number(surah));
  if (!meta) return {};
  return { title: locale === "ar" ? `سورة ${meta.nameAr}` : `Surah ${meta.transliteration}` };
}

export default async function SurahPage({ params }: PageProps<"/[locale]/quran/[surah]">) {
  const { locale, surah } = await params;
  setRequestLocale(locale);
  const n = Number(surah);
  const meta = await getSurah(n);
  if (!meta) notFound();
  const t = await getTranslations("reader");
  const verses = await getVerses(n);
  // The basmala heading is shown from the corpus text of 1:1 (never retyped).
  const basmala = n !== 1 && n !== 9 ? (await getVerse(1, 1))?.text : null;

  return (
    <Container className="py-10">
      <header className="paper ornament mb-6 px-6 py-8 text-center">
        <p className="text-sm text-ink-soft">
          {formatNumber(locale, meta.number)} · {meta.revelation === "meccan" ? t("meccan") : t("medinan")} ·{" "}
          {t("verses", { count: meta.verses })}
        </p>
        <h1 className="quran mt-2 text-5xl text-emerald-950" lang="ar">
          سورة {meta.nameAr}
        </h1>
        {locale === "en" ? (
          <p className="font-display mt-1 text-xl text-emerald-800">
            {meta.transliteration} — {meta.nameEn}
          </p>
        ) : null}
      </header>

      <ReaderControls>
        {basmala ? (
          <p className="quran quran-body mb-2 text-center text-emerald-900" lang="ar" title={t("bismillahNote")}>
            {basmala}
          </p>
        ) : null}
        <ol className="verse-list quran quran-body space-y-3" lang="ar" dir="rtl">
          {verses.map((v) => (
            <li key={v.key} id={`v${v.ayah}`} className="verse-block group rounded-xl border border-transparent px-3 py-1 hover:border-line hover:bg-paper">
              {v.words.map((w, i) => (
                <span key={w.location}>
                  <Link href={`/quran/${n}/${v.ayah}?w=${i + 1}`} className="rounded px-0.5 transition hover:bg-gold-50 hover:text-emerald-800">
                    {w.text}
                  </Link>{" "}
                </span>
              ))}
              <span className="ayah-mark">﴿{formatNumber("ar", v.ayah)}﴾</span>
              <span className="verse-tools ms-2 align-middle font-sans text-sm opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100" dir={locale === "ar" ? "rtl" : "ltr"}>
                <Link href={`/quran/${n}/${v.ayah}`} className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs text-emerald-800" lang={locale}>
                  {t("analyse")}
                </Link>
              </span>
            </li>
          ))}
        </ol>
      </ReaderControls>

      <p className="mt-8 text-xs text-ink-soft">{t("textSource")}</p>
      <nav className="mt-6 flex justify-between text-sm">
        {n > 1 ? <Link href={`/quran/${n - 1}`} className="text-emerald-700 underline underline-offset-4">{t("prevSurah")}</Link> : <span />}
        {n < 114 ? <Link href={`/quran/${n + 1}`} className="text-emerald-700 underline underline-offset-4">{t("nextSurah")}</Link> : <span />}
      </nav>
    </Container>
  );
}
