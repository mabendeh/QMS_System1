/**
 * Pattern detection over the Quran text. Pure functions (no I/O), used by scripts/build-data.ts
 * and unit tests. Everything here is a mechanical observation about the text: what repeats, what
 * occurs together, how verses end. Interpretation is deliberately out of scope.
 */
import { normalizeArabic } from "./arabic";

export type PatternVerse = { key: string; surah: number; words: string[]; roots: (string | null)[]; text: string };

export type Refrain = { id: string; text: string; count: number; surahs: number; verses: string[] };
export type Phrase = { id: string; text: string; n: number; count: number; verses: string[] };
export type RootPair = { a: string; b: string; count: number; countA: number; countB: number; pmi: number };
export type SurahEndings = { surah: number; verses: number; top: { letter: string; count: number }[]; share: number };
export type Patterns = { refrains: Refrain[]; phrases: Phrase[]; rootPairs: RootPair[]; endings: SurahEndings[] };

const norm = (w: string) => normalizeArabic(w).replace(/[^\u0621-\u064A]/g, "");

/** Verses whose wording is identical (ignoring diacritics) to at least one other verse. */
export function findRefrains(verses: PatternVerse[]): Refrain[] {
  const groups = new Map<string, PatternVerse[]>();
  for (const v of verses) {
    const k = v.words.map(norm).join(" ");
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(v);
  }
  return [...groups.values()]
    .filter((g) => g.length >= 2)
    .map((g) => ({
      id: g[0].key.replace(":", "-"),
      text: g[0].text,
      count: g.length,
      surahs: new Set(g.map((v) => v.surah)).size,
      verses: g.map((v) => v.key),
    }))
    .sort((x, y) => y.count - x.count || x.verses[0].localeCompare(y.verses[0], "en", { numeric: true }));
}

/**
 * Recurring word sequences inside verses (3 to 8 words). A sequence is dropped when a longer
 * sequence containing it occurs exactly as often (it is then just a fragment of the longer one).
 */
export function findPhrases(verses: PatternVerse[], opts = { min3: 8, minLong: 4, top: 240 }): Phrase[] {
  const MAXN = 8;
  type Hit = { count: number; verses: Set<string>; text: string; n: number };
  const byN: Map<string, Hit>[] = Array.from({ length: MAXN + 1 }, () => new Map());
  for (const v of verses) {
    const nw = v.words.map(norm);
    for (let n = 3; n <= MAXN; n++) {
      for (let i = 0; i + n <= nw.length; i++) {
        const k = nw.slice(i, i + n).join(" ");
        let h = byN[n].get(k);
        if (!h) byN[n].set(k, (h = { count: 0, verses: new Set(), text: v.words.slice(i, i + n).join(" "), n }));
        h.count++;
        h.verses.add(v.key);
      }
    }
  }
  for (let n = 3; n <= MAXN; n++) {
    const min = n === 3 ? opts.min3 : opts.minLong;
    for (const [k, h] of byN[n]) if (h.count < min) byN[n].delete(k);
  }
  // Mark fragments of longer sequences with the same count. Marked sequences still mark their own
  // fragments (so a whole chain goes), and are only removed afterwards.
  const fragment = new Set<string>();
  for (let n = MAXN; n > 3; n--) {
    for (const [k, h] of byN[n]) {
      const parts = k.split(" ");
      for (const sub of [parts.slice(1).join(" "), parts.slice(0, -1).join(" ")]) {
        if (byN[n - 1].get(sub)?.count === h.count) fragment.add(sub);
      }
    }
  }
  for (let n = 3; n <= MAXN; n++) for (const k of fragment) byN[n].delete(k);
  const all: Phrase[] = [];
  for (let n = 3; n <= MAXN; n++)
    for (const [k, h] of byN[n])
      all.push({ id: k.replace(/ /g, "-"), text: h.text, n, count: h.count, verses: [...h.verses] });
  return all.sort((x, y) => y.count * (y.n - 1) - x.count * (x.n - 1) || y.count - x.count).slice(0, opts.top);
}

/**
 * Roots that occur in the same verse far more often than chance (pointwise mutual information
 * over verses), with a minimum number of shared verses so rare coincidences are excluded.
 */
export function findRootPairs(verses: PatternVerse[], opts = { minShared: 15, top: 80 }): RootPair[] {
  const single = new Map<string, number>();
  const pair = new Map<string, number>();
  for (const v of verses) {
    const roots = [...new Set(v.roots.filter((r): r is string => Boolean(r)))].sort();
    for (const r of roots) single.set(r, (single.get(r) ?? 0) + 1);
    for (let i = 0; i < roots.length; i++)
      for (let j = i + 1; j < roots.length; j++) {
        const k = `${roots[i]}|${roots[j]}`;
        pair.set(k, (pair.get(k) ?? 0) + 1);
      }
  }
  const N = verses.length;
  const out: RootPair[] = [];
  for (const [k, count] of pair) {
    if (count < opts.minShared) continue;
    const [a, b] = k.split("|");
    const countA = single.get(a)!;
    const countB = single.get(b)!;
    out.push({ a, b, count, countA, countB, pmi: Math.round(Math.log2((count * N) / (countA * countB)) * 100) / 100 });
  }
  return out.sort((x, y) => y.pmi - x.pmi || y.count - x.count).slice(0, opts.top);
}

/** Final written letter of each verse's last word, per surah (the basis of verse-ending rhyme). */
export function findEndings(verses: PatternVerse[]): SurahEndings[] {
  const bySurah = new Map<number, Map<string, number>>();
  const totals = new Map<number, number>();
  for (const v of verses) {
    const last = norm(v.words[v.words.length - 1] ?? "");
    const letter = last.slice(-1);
    if (!letter) continue;
    if (!bySurah.has(v.surah)) bySurah.set(v.surah, new Map());
    const m = bySurah.get(v.surah)!;
    m.set(letter, (m.get(letter) ?? 0) + 1);
    totals.set(v.surah, (totals.get(v.surah) ?? 0) + 1);
  }
  return [...bySurah.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([surah, m]) => {
      const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([letter, count]) => ({ letter, count }));
      const verseCount = totals.get(surah)!;
      return { surah, verses: verseCount, top, share: Math.round((top[0].count / verseCount) * 1000) / 1000 };
    });
}

export function detectPatterns(verses: PatternVerse[]): Patterns {
  return {
    refrains: findRefrains(verses),
    phrases: findPhrases(verses),
    rootPairs: findRootPairs(verses),
    endings: findEndings(verses),
  };
}
