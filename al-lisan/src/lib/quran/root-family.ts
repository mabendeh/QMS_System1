import "server-only";
import { getRoot, getSurahs, getVerses } from "./data";
import type { ParsedSegment } from "./morphology";

/**
 * The family of a root, grouped by morphological class: which verb forms (فَعَلَ، أَفْعَلَ …),
 * which participles and verbal nouns, which plain nouns and adjectives the Quran actually uses.
 *
 * Every number is a count of Quranic Arabic Corpus tags on the stem of each word. The grouping
 * is grammatical, not semantic: two lemmas in one group are built the same way, not said to
 * mean the same thing.
 */

export const CLASSES = ["verb", "act", "pass", "vn", "adj", "noun"] as const;
export type WordClass = (typeof CLASSES)[number];

export type FamilyLemma = {
  lemma: string;
  count: number;
  /** Distinct written forms with their counts, most frequent first (at most 6). */
  forms: { text: string; count: number }[];
  first: string; // "s:a:w" of the first occurrence in mushaf order
  passive: number; // verbs only: occurrences in the passive voice
};
export type FamilyGroup = {
  cls: WordClass;
  /** Verb form number (1–12) when the class carries one, else null. */
  vf: string | null;
  pattern: string | null;
  roman: string | null;
  count: number;
  lemmas: FamilyLemma[];
};
export type RootFamily = {
  root: string;
  count: number;
  groups: FamilyGroup[];
  surahs: number; // number of surahs the root appears in
  meccan: number;
  medinan: number;
  /** The surahs with the most occurrences, top 8. */
  topSurahs: { s: number; n: number }[];
};

export function classOf(stem: ParsedSegment): WordClass {
  if (stem.coarse === "V") return "verb";
  const d = stem.raw.split("|");
  if (d.includes("ACT_PCPL")) return "act";
  if (d.includes("PASS_PCPL")) return "pass";
  if (d.includes("VN")) return "vn";
  if (stem.pos === "ADJ") return "adj";
  return "noun";
}

const cache = new Map<string, Promise<RootFamily | null>>();

export function getRootFamily(root: string): Promise<RootFamily | null> {
  if (!cache.has(root)) cache.set(root, build(root));
  return cache.get(root)!;
}

async function build(root: string): Promise<RootFamily | null> {
  const entry = await getRoot(root);
  if (!entry) return null;
  const surahMeta = await getSurahs();
  const wanted = new Set(entry.locs);
  const bySurahLocs = new Map<number, number>();
  for (const l of entry.locs) {
    const s = Number(l.split(":")[0]);
    bySurahLocs.set(s, (bySurahLocs.get(s) ?? 0) + 1);
  }

  type Acc = { group: FamilyGroup; lemmas: Map<string, { l: FamilyLemma; forms: Map<string, number> }> };
  const groups = new Map<string, Acc>();
  let meccan = 0;
  let medinan = 0;

  for (const s of [...bySurahLocs.keys()].sort((a, b) => a - b)) {
    const isMeccan = surahMeta[s - 1]?.revelation === "meccan";
    for (const v of await getVerses(s)) {
      v.words.forEach((w, k) => {
        if (!wanted.has(w.location)) return;
        const stem = w.segments.find((g) => g.root === root) ?? w.stem;
        const cls = classOf(stem);
        const vf = cls === "verb" || cls === "act" || cls === "pass" || cls === "vn" ? (stem.verbForm?.n ?? null) : null;
        const key = `${cls}|${vf ?? ""}`;
        let acc = groups.get(key);
        if (!acc) {
          acc = {
            group: { cls, vf, pattern: vf ? (stem.verbForm?.pattern ?? null) : null, roman: vf ? (stem.verbForm?.roman ?? null) : null, count: 0, lemmas: [] },
            lemmas: new Map(),
          };
          groups.set(key, acc);
        }
        acc.group.count++;
        const lemma = stem.lemma ?? w.lemma ?? "—";
        let le = acc.lemmas.get(lemma);
        if (!le) {
          le = { l: { lemma, count: 0, forms: [], first: w.location, passive: 0 }, forms: new Map() };
          acc.lemmas.set(lemma, le);
        }
        le.l.count++;
        if (stem.voice) le.l.passive++;
        const text = v.tanzilWords?.[k] ?? w.text;
        le.forms.set(text, (le.forms.get(text) ?? 0) + 1);
        if (isMeccan) meccan++;
        else medinan++;
      });
    }
  }

  const order = (g: FamilyGroup) => CLASSES.indexOf(g.cls) * 100 + Number(g.vf ?? 0);
  const out: FamilyGroup[] = [...groups.values()]
    .map(({ group, lemmas }) => ({
      ...group,
      lemmas: [...lemmas.values()]
        .map(({ l, forms }) => ({
          ...l,
          forms: [...forms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([text, count]) => ({ text, count })),
        }))
        .sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => order(a) - order(b));

  return {
    root,
    count: entry.count,
    groups: out,
    surahs: bySurahLocs.size,
    meccan,
    medinan,
    topSurahs: [...bySurahLocs.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 8).map(([s, n]) => ({ s, n })),
  };
}
