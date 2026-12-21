import "server-only";
import { getRootIndex, getSurah, getVerses } from "./data";

/**
 * Surah structure profile: purely quantitative facts computed from the corpus.
 * "Distinctive" roots are a statistic (relative frequency: share of this surah's words vs. share of
 * all Quranic words, with a minimum count), not a thematic claim.
 */

type RootStats = { surahs: Map<string, number>; total: Map<string, number>; totalWords: number };
let stats: Promise<RootStats> | null = null;
/** Per root: number of surahs it occurs in and total occurrences; plus the Quran's total word count. */
function getRootStats() {
  stats ??= (async () => {
    const idx = await getRootIndex();
    const surahs = new Map<string, number>();
    const total = new Map<string, number>();
    for (const [root, e] of Object.entries(idx)) {
      surahs.set(root, new Set(e.locs.map((l) => l.split(":")[0])).size);
      total.set(root, e.count);
    }
    let totalWords = 0;
    for (let s = 1; s <= 114; s++) totalWords += (await getVerses(s)).reduce((n, v) => n + v.words.length, 0);
    return { surahs, total, totalWords };
  })();
  return stats;
}

/** Minimum occurrences in the surah for a root to count as distinctive (avoids one-off noise). */
export const minDistinctiveCount = (surahWords: number) => (surahWords >= 1000 ? 5 : surahWords >= 200 ? 3 : 2);

export type SurahProfile = {
  verses: number;
  words: number;
  shortest: { ayah: number; words: number };
  longest: { ayah: number; words: number };
  initials: string | null;
  /** ratio: how many times more frequent the root is here than across the whole Quran */
  distinctiveRoots: { root: string; count: number; surahsWithRoot: number; ratio: number }[];
  frequentRoots: { root: string; count: number }[];
};

export async function getSurahProfile(surah: number, top = 8): Promise<SurahProfile | null> {
  const meta = await getSurah(surah);
  if (!meta) return null;
  const verses = await getVerses(surah);
  const counts = new Map<string, number>();
  let words = 0;
  let shortest = { ayah: 1, words: Infinity };
  let longest = { ayah: 1, words: 0 };
  for (const v of verses) {
    words += v.words.length;
    if (v.words.length < shortest.words) shortest = { ayah: v.ayah, words: v.words.length };
    if (v.words.length > longest.words) longest = { ayah: v.ayah, words: v.words.length };
    for (const w of v.words) if (w.root) counts.set(w.root, (counts.get(w.root) ?? 0) + 1);
  }
  const first = verses[0]?.words[0];
  const initials = first?.segments.some((s) => s.pos === "INL") ? first.text : null;

  const st = await getRootStats();
  const min = minDistinctiveCount(words);
  const distinctiveRoots = [...counts]
    .filter(([, c]) => c >= min)
    .map(([root, count]) => ({
      root,
      count,
      surahsWithRoot: st.surahs.get(root) ?? 1,
      ratio: count / words / ((st.total.get(root) ?? count) / st.totalWords),
    }))
    .filter((r) => r.surahsWithRoot < 114 && r.ratio > 1)
    .sort((a, b) => b.ratio - a.ratio || b.count - a.count)
    .slice(0, top)
    .map((r) => ({ ...r, ratio: Math.round(r.ratio * 10) / 10 }));
  return {
    verses: verses.length,
    words,
    shortest,
    longest,
    initials,
    distinctiveRoots,
    frequentRoots: [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, top)
      .map(([root, count]) => ({ root, count })),
  };
}
