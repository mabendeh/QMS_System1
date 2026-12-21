import "server-only";
import { getRootIndex, getVerse } from "./data";

/**
 * "Related verses" = verses that share Arabic roots with the selected verse, ranked by
 * how rare the shared roots are (inverse document frequency). This is a transparent,
 * lexical criterion: sharing vocabulary does NOT imply the passages mean the same thing,
 * and the UI says so.
 */
export type RelatedVerse = { key: string; surah: number; ayah: number; sharedRoots: string[]; score: number };

export async function getRelatedVerses(surah: number, ayah: number, limit = 8): Promise<RelatedVerse[]> {
  const verse = await getVerse(surah, ayah);
  if (!verse) return [];
  const roots = [...new Set(verse.words.map((w) => w.root).filter(Boolean) as string[])];
  const index = await getRootIndex();
  const totalVerses = 6236;

  const scores = new Map<string, { roots: Set<string>; score: number }>();
  for (const r of roots) {
    const entry = index[r];
    if (!entry) continue;
    const verseKeys = new Set(entry.locs.map((l) => l.split(":").slice(0, 2).join(":")));
    const idf = Math.log(totalVerses / verseKeys.size);
    for (const k of verseKeys) {
      if (k === verse.key) continue;
      const cur = scores.get(k) ?? { roots: new Set<string>(), score: 0 };
      cur.roots.add(r);
      cur.score += idf;
      scores.set(k, cur);
    }
  }
  return [...scores.entries()]
    .filter(([, v]) => v.roots.size >= Math.min(2, roots.length))
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, limit)
    .map(([key, v]) => {
      const [s, a] = key.split(":").map(Number);
      return { key, surah: s, ayah: a, sharedRoots: [...v.roots], score: Number(v.score.toFixed(2)) };
    });
}

/** Roots that recur within a window of verses (for passage cohesion display). */
export async function getRepeatedRootsInPassage(surah: number, from: number, to: number) {
  const counts = new Map<string, string[]>();
  for (let a = from; a <= to; a++) {
    const v = await getVerse(surah, a);
    if (!v) continue;
    for (const w of v.words) {
      if (!w.root) continue;
      if (!counts.has(w.root)) counts.set(w.root, []);
      counts.get(w.root)!.push(w.location);
    }
  }
  return [...counts.entries()]
    .filter(([, locs]) => locs.length > 1)
    .map(([root, locs]) => ({ root, locs }))
    .sort((a, b) => b.locs.length - a.locs.length);
}
