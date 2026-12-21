import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ClaimList } from "@/components/verse/ClaimList";
import { VerseActions } from "@/components/verse/VerseActions";
import { WordAnalysis } from "@/components/verse/WordAnalysis";
import { buttonClass, Card, Container, LockedNotice, Notice, SectionTitle } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getCurated } from "@/lib/analysis/curated";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { countArgs, formatNumber, patternHref, verseHref } from "@/lib/format";
import { getAdjacentKeys, getSurah, getSurahs, getVerse } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";
import { getVersePatterns } from "@/lib/quran/patterns";
import { getRelatedVerses, getRepeatedRootsInPassage } from "@/lib/quran/related";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";
import { TafsirPanel } from "@/components/tafsir/TafsirPanel";
import { getTafsirsLight } from "@/lib/tafsir/fetch";
import { getShahrourReading } from "@/lib/shahrour/reading";

type Props = PageProps<"/[locale]/quran/[surah]/[ayah]">;

export async function generateMetadata({ params }: Props) {
  const { locale, surah, ayah } = await params;
  const meta = await getSurah(Number(surah));
  if (!meta) return {};
  const name = locale === "ar" ? `سورة ${meta.nameAr}` : meta.transliteration;
  return { title: `${name} ${surah}:${ayah}` };
}

export default async function VersePage({ params, searchParams }: Props) {
  const { locale: loc, surah: sParam, ayah: aParam } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const sp = await searchParams;
  const surah = Number(sParam);
  const ayah = Number(aParam);
  const verse = await getVerse(surah, ayah);
  const meta = await getSurah(surah);
  if (!verse || !meta) notFound();

  const t = await getTranslations("verse");
  const tt = await getTranslations("tafsir");
  const [tafsirs, shahrour] = await Promise.all([getTafsirsLight(surah, ayah), getShahrourReading(surah, ayah)]);
  const tc = await getTranslations("common");
  const ta = await getTranslations("analysis");
  const wordIndex = Math.min(Math.max(Number(sp.w) || 1, 1), verse.words.length);
  const parallel = sp.parallel === "1";
  const selected = verse.words[wordIndex - 1];
  const curated = getCurated(verse.key);
  const curatedWord = curated?.words.find((w) => w.word === wordIndex);

  const user = await getCurrentUser();
  const plan = await getUserPlan(user?.id);
  const researcherName = (await getPlans()).find((p) => p.id === "researcher")?.name[locale] ?? "Researcher";

  let bookmarked = false;
  if (user) {
    const supabase = await getSupabase();
    const { data } = (await supabase
      ?.from("bookmarks")
      .select("id")
      .eq("surah", surah)
      .eq("ayah", ayah)
      .is("word_position", null)
      .maybeSingle()) ?? { data: null };
    bookmarked = Boolean(data);
  }

  const { prev, next } = await getAdjacentKeys(surah, ayah);
  const [prevVerse, nextVerse] = await Promise.all([
    prev ? getVerse(prev.surah, prev.ayah) : undefined,
    next ? getVerse(next.surah, next.ayah) : undefined,
  ]);
  const surahs = await getSurahs();
  const surahName = (n: number) => (locale === "ar" ? surahs[n - 1].nameAr : surahs[n - 1].transliteration);

  const from = Math.max(1, ayah - 3);
  const to = Math.min(meta.verses, ayah + 3);
  const repeated = await getRepeatedRootsInPassage(surah, from, to);
  const tp = await getTranslations("patterns");
  const versePatterns = await getVersePatterns(verse.key);
  const related = plan.entitlements.relatedVerses ? await getRelatedVerses(surah, ayah) : [];
  const relatedTexts = await Promise.all(related.map((r) => getVerse(r.surah, r.ayah)));

  const parallelHref = { pathname: `/quran/${surah}/${ayah}`, query: { w: String(wordIndex), ...(parallel ? {} : { parallel: "1" }) } };

  return (
    <Container className="py-10">
      <nav className="mb-4 text-sm text-ink-soft" aria-label="breadcrumb">
        <Link href="/quran" className="hover:text-emerald-800">{tc("nav.quran")}</Link>
        <span className="mx-2">/</span>
        <Link href={`/quran/${surah}#v${ayah}`} className="hover:text-emerald-800">{surahName(surah)}</Link>
        <span className="mx-2">/</span>
        <span dir="ltr">{surah}:{ayah}</span>
      </nav>

      {/* The verse, word by word */}
      <Card className="text-center">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <h1 className="font-display text-xl text-emerald-900">
            {t("title", { surah: surahName(surah), ayah: formatNumber(locale, ayah) })}
          </h1>
          {curated ? (
            <span className="rounded-full bg-gold-50 px-3 py-1 text-xs text-ink ring-1 ring-gold-soft">
              {t("curatedBadge")} · {curated.status === "reviewed" ? t("curatedStatusReviewed") : t("curatedStatus")}
            </span>
          ) : null}
        </div>
        <p className="quran mt-6 text-4xl text-emerald-950 sm:text-5xl" lang="ar" data-testid="verse-text">
          {verse.words.map((w, i) => (
            <span key={w.location}>
              <Link
                href={verseHref(surah, ayah, i + 1)}
                aria-current={i + 1 === wordIndex ? "true" : undefined}
                className={`rounded-lg px-1 transition ${i + 1 === wordIndex ? "bg-gold-50 text-emerald-800 ring-1 ring-gold-soft" : "hover:bg-emerald-50"}`}
                scroll={false}
              >
                {verse.tanzilWords?.[i] ?? w.text}
              </Link>{" "}
            </span>
          ))}
          <span className="ayah-mark">﴿{formatNumber("ar", ayah)}﴾</span>
        </p>
        <p className="mt-2 text-sm text-ink-soft">{t("selectWord")}</p>
        <div className="mt-4 flex items-center justify-between text-sm">
          {prev ? <Link href={verseHref(prev.surah, prev.ayah)} className="text-emerald-700 underline underline-offset-4">{tc("previous")} <span dir="ltr">({prev.surah}:{prev.ayah})</span></Link> : <span />}
          <Link href={parallelHref} className="text-xs text-ink-soft underline underline-offset-4">
            {parallel ? "✓ " : ""}{t("parallel")}
          </Link>
          {next ? <Link href={verseHref(next.surah, next.ayah)} className="text-emerald-700 underline underline-offset-4">{tc("next")} <span dir="ltr">({next.surah}:{next.ayah})</span></Link> : <span />}
        </div>
      </Card>

      {curated ? (
        <Card className="mt-6">
          <SectionTitle>{t("curatedSummary")}</SectionTitle>
          <p className="text-lg text-ink">{curated.summary[locale]}</p>
          {parallel ? (
            <p className="mt-2 text-ink-soft" lang={locale === "ar" ? "en" : "ar"} dir={locale === "ar" ? "ltr" : "rtl"}>
              {curated.summary[locale === "ar" ? "en" : "ar"]}
            </p>
          ) : null}
          <div className="mt-4">
            <ClaimList claims={curated.context} parallel={parallel} />
          </div>
        </Card>
      ) : (
        <div className="mt-6">
          <Notice>{t("noCurated")}</Notice>
        </div>
      )}

      <Card className="mt-6" id="tafsir">
        <SectionTitle sub={tt("lead")}>{tt("heading")}</SectionTitle>
        <TafsirPanel texts={tafsirs.map(({ source, text, filedUnder }) => ({ source, text, filedUnder }))} surah={surah} ayah={ayah} shahrour={shahrour ?? undefined} />
      </Card>

      <div className="mt-6">
        <Link href={{ pathname: "/analysis", query: { surah: String(surah), from: String(ayah), to: String(ayah) } }} className={buttonClass} data-testid="analysis-link">
          {ta("linkVerse")} →
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <WordAnalysis word={selected} curated={curatedWord} plan={plan} parallel={parallel} upgradePlanName={researcherName} />

        <div className="space-y-6">
          {/* Context engine */}
          <Card>
            <SectionTitle>{t("context.heading")}</SectionTitle>
            <ol className="space-y-3">
              <li>
                <p className="text-xs text-ink-soft">{t("context.previous")}</p>
                {prevVerse && prevVerse.surah === surah ? (
                  <Link href={verseHref(prevVerse.surah, prevVerse.ayah)} className="quran block text-xl hover:text-emerald-700" lang="ar">
                    {prevVerse.text} <span className="ayah-mark">﴿{formatNumber("ar", prevVerse.ayah)}﴾</span>
                  </Link>
                ) : (
                  <p className="text-sm text-ink-soft">{t("context.startOfSurah")}</p>
                )}
              </li>
              <li className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs text-emerald-800">{t("context.current")}</p>
                <p className="quran text-xl" lang="ar">{verse.text}</p>
              </li>
              <li>
                <p className="text-xs text-ink-soft">{t("context.following")}</p>
                {nextVerse && nextVerse.surah === surah ? (
                  <Link href={verseHref(nextVerse.surah, nextVerse.ayah)} className="quran block text-xl hover:text-emerald-700" lang="ar">
                    {nextVerse.text} <span className="ayah-mark">﴿{formatNumber("ar", nextVerse.ayah)}﴾</span>
                  </Link>
                ) : (
                  <p className="text-sm text-ink-soft">{t("context.endOfSurah")}</p>
                )}
              </li>
            </ol>

            <h3 className="font-display mt-6 text-lg text-emerald-900">
              {t("context.repeated")} <span className="text-sm text-ink-soft">· {t("context.passage")} <span dir="ltr">{surah}:{from}–{to}</span></span>
            </h3>
            {repeated.length ? (
              <ul className="mt-2 flex flex-wrap gap-2" data-testid="repeated-roots">
                {repeated.slice(0, 12).map((r) => (
                  <li key={r.root}>
                    <Link href={`/root/${encodeURIComponent(r.root)}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ivory px-3 py-1 text-sm hover:border-gold-soft">
                      <span className="ar-inline" lang="ar">{spacedRoot(r.root)}</span>
                      <span className="text-xs text-ink-soft">×{formatNumber(locale, r.locs.length)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">{t("context.noRepeated")}</p>
            )}
          </Card>

          <Card>
            <SectionTitle sub={t("context.relatedNote")}>{t("context.related")}</SectionTitle>
            {plan.entitlements.relatedVerses ? (
              <ul className="space-y-3" data-testid="related-verses">
                {related.map((r, i) => (
                  <li key={r.key} className="border-b border-line/70 pb-3 last:border-0">
                    <Link href={verseHref(r.surah, r.ayah)} className="text-sm text-emerald-700 underline underline-offset-4">
                      {surahName(r.surah)} <span dir="ltr">{r.key}</span>
                    </Link>
                    <p className="quran text-lg" lang="ar">{relatedTexts[i]?.text}</p>
                    <p className="text-xs text-ink-soft">
                      {t("context.sharedRoots")}: <span className="ar-inline" lang="ar">{r.sharedRoots.map(spacedRoot).join("، ")}</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <LockedNotice plan={researcherName} />
            )}
          </Card>

          {versePatterns.refrain || versePatterns.phrases.length ? (
            <Card data-testid="verse-patterns">
              <SectionTitle sub={tp("inThisVerseNote")}>{tp("inThisVerse")}</SectionTitle>
              {versePatterns.refrain ? (
                <p className="text-sm">
                  <Link href={patternHref("refrain", versePatterns.refrain.id)} className="text-emerald-700 underline underline-offset-4">
                    {tp("verseRefrain")}
                  </Link>{" "}
                  <span className="text-ink-soft">({tp("times", countArgs(locale, versePatterns.refrain.count))})</span>
                </p>
              ) : null}
              {versePatterns.phrases.length ? (
                <>
                  <p className="mt-3 text-xs text-ink-soft">{tp("versePhrases")}</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {versePatterns.phrases.map((ph) => (
                      <li key={ph.id}>
                        <Link
                          href={patternHref("phrase", ph.id)}
                          className="inline-flex items-baseline gap-2 rounded-full border border-line bg-ivory px-3 py-0.5 hover:border-gold-soft"
                        >
                          <span className="quran text-lg leading-normal" lang="ar">{ph.text}</span>
                          <span className="text-xs text-ink-soft tabular-nums">{formatNumber(locale, ph.count)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <VerseActions surah={surah} ayah={ayah} signedIn={Boolean(user)} initiallyBookmarked={bookmarked} />
            <Link href={{ pathname: "/assistant", query: { verse: verse.key } }} className="mt-4 inline-block text-sm text-emerald-700 underline underline-offset-4">
              {t("askCompanion")} →
            </Link>
          </Card>
        </div>
      </div>

      {curated?.reflection.length ? (
        <Card className="mt-6">
          <SectionTitle>{t("reflection")}</SectionTitle>
          <ol className="list-decimal space-y-2 ps-6">
            {curated.reflection.map((q, i) => (
              <li key={i}>
                {q[locale]}
                {parallel ? (
                  <span className="block text-sm text-ink-soft" lang={locale === "ar" ? "en" : "ar"} dir={locale === "ar" ? "ltr" : "rtl"}>
                    {q[locale === "ar" ? "en" : "ar"]}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
    </Container>
  );
}
