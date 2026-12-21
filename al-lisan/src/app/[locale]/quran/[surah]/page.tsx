import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReaderControls } from "@/components/reader/ReaderControls";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { countArgs, formatNumber } from "@/lib/format";
import { getSurah, getVerses } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";
import { getSurahProfile, minDistinctiveCount } from "@/lib/quran/structure";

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
  const ta = await getTranslations("analysis");
  const verses = await getVerses(n);
  // The basmala heading exactly as Tanzil writes it for this surah (never retyped).
  const basmala = meta.basmala;
  const profile = await getSurahProfile(n);
  const tp = await getTranslations("reader.profile");
  const num = (x: number) => formatNumber(locale, x);

  return (
    <Container className="py-10">
      <header className="paper ornament mb-6 px-6 py-8 text-center">
        <p className="text-sm text-ink-soft">
          {formatNumber(locale, meta.number)} · {meta.revelation === "meccan" ? t("meccan") : t("medinan")} ·{" "}
          {t("verses", countArgs(locale, meta.verses))}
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

      {profile ? (
        <details className="paper mb-6 px-5 py-4" data-testid="surah-profile">
          <summary className="cursor-pointer font-display text-lg text-emerald-900">{tp("title")}</summary>
          <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-ink-soft">{tp("verses")}</dt><dd className="text-lg">{num(profile.verses)}</dd></div>
            <div><dt className="text-ink-soft">{tp("words")}</dt><dd className="text-lg">{num(profile.words)}</dd></div>
            <div>
              <dt className="text-ink-soft">{tp("shortest")}</dt>
              <dd><Link href={`/quran/${n}/${profile.shortest.ayah}`} className="text-emerald-700 underline underline-offset-4">{tp("wordsIn", { verse: num(profile.shortest.ayah), count: num(profile.shortest.words) })}</Link></dd>
            </div>
            <div>
              <dt className="text-ink-soft">{tp("longest")}</dt>
              <dd><Link href={`/quran/${n}/${profile.longest.ayah}`} className="text-emerald-700 underline underline-offset-4">{tp("wordsIn", { verse: num(profile.longest.ayah), count: num(profile.longest.words) })}</Link></dd>
            </div>
            {profile.initials ? (
              <div className="sm:col-span-2 lg:col-span-4">
                <dt className="text-ink-soft">{tp("initials")}</dt>
                <dd><span className="quran inline-block text-2xl" lang="ar">{profile.initials}</span></dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="font-display text-emerald-900">{tp("distinctive")}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {profile.distinctiveRoots.map((r) => (
                  <li key={r.root}>
                    <Link href={`/root/${encodeURIComponent(r.root)}`} className="inline-flex items-baseline gap-1.5 rounded-full border border-line bg-ivory px-3 py-1 hover:border-gold-soft">
                      <span className="ar-inline" lang="ar">{spacedRoot(r.root)}</span>
                      <span className="text-xs text-ink-soft">×{num(r.count)} · {tp("ratio", { ratio: formatNumber(locale, r.ratio) })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-soft">{tp("distinctiveNote", { min: num(minDistinctiveCount(profile.words)) })}</p>
            </div>
            <div>
              <h3 className="font-display text-emerald-900">{tp("frequent")}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {profile.frequentRoots.map((r) => (
                  <li key={r.root}>
                    <Link href={`/root/${encodeURIComponent(r.root)}`} className="inline-flex items-baseline gap-1.5 rounded-full border border-line bg-ivory px-3 py-1 hover:border-gold-soft">
                      <span className="ar-inline" lang="ar">{spacedRoot(r.root)}</span>
                      <span className="text-xs text-ink-soft">×{num(r.count)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-xs text-ink-soft">{tp("source")}</p>
        </details>
      ) : null}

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
                    {v.tanzilWords?.[i] ?? w.text}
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
      <p className="mt-8 text-center">
        <Link href={{ pathname: "/analysis", query: { surah: String(n), scope: "surah" } }} className="text-emerald-700 underline underline-offset-4">{ta("linkSurah")} →</Link>
      </p>
      <nav className="mt-6 flex justify-between text-sm">
        {n > 1 ? <Link href={`/quran/${n - 1}`} className="text-emerald-700 underline underline-offset-4">{t("prevSurah")}</Link> : <span />}
        {n < 114 ? <Link href={`/quran/${n + 1}`} className="text-emerald-700 underline underline-offset-4">{t("nextSurah")}</Link> : <span />}
      </nav>
    </Container>
  );
}
