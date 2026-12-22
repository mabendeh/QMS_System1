import "server-only";
import { stripDiacritics } from "../quran/arabic";
import { getSurahs, getVerses } from "../quran/data";
import { getSurahStudy, type Segment } from "../quran/verse-types";
import type { VerseType } from "../quran/verse-type-meta";
import { ALL_CONCEPTS, CATEGORIES, type Term } from "./taxonomy";

/**
 * The Topic Atlas index: every verse of the Quran checked against every concept's vocabulary.
 *
 * A verse is linked to a concept when one of its words carries the concept's root (and lemma,
 * where the concept narrows it) or names the concept's proper noun. The link stores which words
 * matched, so every relationship is traceable to the text. Links are computed, not reviewed:
 * the atlas labels them so, and never ranks one topic as a verse's "real" subject.
 *
 * Relationships between concepts are co-occurrence in the same verse, scored by log-likelihood
 * against chance. That is evidence of association in the text, not a claim about meaning.
 */

const bare = (s: string) => stripDiacritics(s);

type Matcher = { concept: string; lemmas: Set<string> | null };
function buildMatchers() {
  const byRoot = new Map<string, Matcher[]>();
  const byPn = new Map<string, string[]>();
  for (const c of ALL_CONCEPTS)
    for (const t of c.terms as Term[]) {
      if ("pn" in t) {
        const k = bare(t.pn);
        byPn.set(k, [...(byPn.get(k) ?? []), c.id]);
      } else {
        const list = byRoot.get(t.root) ?? [];
        list.push({ concept: c.id, lemmas: t.lemmas ? new Set(t.lemmas.map(bare)) : null });
        byRoot.set(t.root, list);
      }
    }
  return { byRoot, byPn };
}

export type VerseRef = { s: number; a: number };
export type AtlasIndex = {
  verses: VerseRef[]; // global verse index → reference
  /** For each global verse: concept id → indices of the matching words. */
  links: Map<string, number[]>[];
  conceptVerses: Map<string, number[]>;
  conceptWords: Map<string, number>;
  surahStart: number[]; // global index of each surah's first verse (1-based surah → index s-1)
  meccan: Set<number>;
};

let cache: Promise<AtlasIndex> | null = null;
export function getAtlasIndex(): Promise<AtlasIndex> {
  return (cache ??= build());
}

async function build(): Promise<AtlasIndex> {
  const { byRoot, byPn } = buildMatchers();
  const surahs = await getSurahs();
  const verses: VerseRef[] = [];
  const links: Map<string, number[]>[] = [];
  const conceptVerses = new Map<string, number[]>();
  const conceptWords = new Map<string, number>();
  const surahStart: number[] = [];
  for (const s of surahs) {
    surahStart.push(verses.length);
    for (const v of await getVerses(s.number)) {
      const m = new Map<string, number[]>();
      v.words.forEach((w, k) => {
        const hit = (id: string) => {
          const l = m.get(id);
          if (l) l.push(k);
          else m.set(id, [k]);
        };
        const lemma = w.lemma ? bare(w.lemma) : null;
        if (w.root) for (const x of byRoot.get(w.root) ?? []) if (!x.lemmas || (lemma && x.lemmas.has(lemma))) hit(x.concept);
        const pn = w.segments.find((g) => g.pos === "PN" && g.lemma);
        if (pn) for (const id of byPn.get(bare(pn.lemma!)) ?? []) hit(id);
      });
      const g = verses.length;
      verses.push({ s: s.number, a: v.ayah });
      links.push(m);
      for (const [id, ws] of m) {
        (conceptVerses.get(id) ?? conceptVerses.set(id, []).get(id)!).push(g);
        conceptWords.set(id, (conceptWords.get(id) ?? 0) + ws.length);
      }
    }
  }
  return { verses, links, conceptVerses, conceptWords, surahStart, meccan: new Set(surahs.filter((s) => s.revelation === "meccan").map((s) => s.number)) };
}

/** Global index of verse s:a. */
export const gIndex = (idx: AtlasIndex, s: number, a: number) => idx.surahStart[s - 1] + a - 1;

export type ConceptStats = { id: string; verses: number; words: number; surahs: number; meccan: number; medinan: number };
export async function conceptStats(id: string): Promise<ConceptStats> {
  const idx = await getAtlasIndex();
  const vs = idx.conceptVerses.get(id) ?? [];
  const surahs = new Set(vs.map((g) => idx.verses[g].s));
  const meccan = vs.filter((g) => idx.meccan.has(idx.verses[g].s)).length;
  return { id, verses: vs.length, words: idx.conceptWords.get(id) ?? 0, surahs: surahs.size, meccan, medinan: vs.length - meccan };
}

/** Distinct verses of a category = union of its concepts' verses. */
export async function categoryVerses(catId: string): Promise<number[]> {
  const idx = await getAtlasIndex();
  const cat = CATEGORIES.find((c) => c.id === catId);
  const set = new Set<number>();
  for (const c of cat?.concepts ?? []) for (const g of idx.conceptVerses.get(c.id) ?? []) set.add(g);
  return [...set].sort((a, b) => a - b);
}

/** Verses per surah (114 entries) for a set of global verse indices. */
export async function perSurah(gs: number[]): Promise<number[]> {
  const idx = await getAtlasIndex();
  const out = new Array(114).fill(0);
  for (const g of gs) out[idx.verses[g].s - 1]++;
  return out;
}

export type Related = { id: string; shared: number; ll: number; expected: number };
/** Concepts that share verses with `id` more often than chance (log-likelihood, a ≥ 3). */
export async function relatedConcepts(id: string, top = 10): Promise<Related[]> {
  const idx = await getAtlasIndex();
  const N = idx.verses.length;
  const A = idx.conceptVerses.get(id) ?? [];
  const nA = A.length;
  const shared = new Map<string, number>();
  for (const g of A) for (const other of idx.links[g].keys()) if (other !== id) shared.set(other, (shared.get(other) ?? 0) + 1);
  const out: Related[] = [];
  for (const [other, a] of shared) {
    const nB = idx.conceptVerses.get(other)?.length ?? 0;
    const expected = (nA * nB) / N;
    if (a < 3 || a <= expected) continue;
    const b = nA - a, c = nB - a, d = N - nA - nB + a;
    const term = (o: number, e: number) => (o > 0 ? o * Math.log(o / e) : 0);
    const E = (r: number, k: number) => (r * k) / N;
    const ll = 2 * (term(a, E(nA, nB)) + term(b, E(nA, N - nB)) + term(c, E(N - nA, nB)) + term(d, E(N - nA, N - nB)));
    if (ll < 10.83) continue; // p < 0.001
    out.push({ id: other, shared: a, ll, expected });
  }
  return out.sort((x, y) => y.ll - x.ll).slice(0, top);
}

export type AtlasVerse = { s: number; a: number; text: string; words: { text: string; hit: boolean }[]; type: VerseType; others: string[] };
export type AtlasPassage = { s: number; from: number; to: number; type: VerseType; verses: AtlasVerse[] };

/**
 * The verses of a concept, grouped into the passages of the surah study (the computed sections
 * of each surah), optionally filtered by surah, discourse type or a second concept.
 */
export async function conceptPassages(id: string, f: { surah?: number; type?: VerseType; with?: string } = {}): Promise<AtlasPassage[]> {
  const idx = await getAtlasIndex();
  let gs = idx.conceptVerses.get(id) ?? [];
  if (f.surah) gs = gs.filter((g) => idx.verses[g].s === f.surah);
  if (f.with) gs = gs.filter((g) => idx.links[g].has(f.with!));
  const bySurah = new Map<number, number[]>();
  for (const g of gs) {
    const s = idx.verses[g].s;
    (bySurah.get(s) ?? bySurah.set(s, []).get(s)!).push(g);
  }
  const out: AtlasPassage[] = [];
  for (const [s, list] of bySurah) {
    const [study, verses] = await Promise.all([getSurahStudy(s), getVerses(s)]);
    const segOf = (a: number): Segment => study.segments.find((x) => a >= x.from && a <= x.to) ?? { from: a, to: a, type: study.verses[a - 1].type, triggers: [], names: [] };
    for (const g of list) {
      const a = idx.verses[g].a;
      const type = study.verses[a - 1].type;
      if (f.type && type !== f.type) continue;
      const seg = segOf(a);
      let p = out[out.length - 1];
      if (!p || p.s !== s || p.from !== seg.from) {
        p = { s, from: seg.from, to: seg.to, type: seg.type, verses: [] };
        out.push(p);
      }
      const v = verses[a - 1];
      const hits = new Set(idx.links[g].get(id) ?? []);
      if (f.with) for (const k of idx.links[g].get(f.with) ?? []) hits.add(k);
      p.verses.push({
        s,
        a,
        text: v.text,
        words: v.words.map((w, k) => ({ text: v.tanzilWords?.[k] ?? w.text, hit: hits.has(k) })),
        type,
        others: [...idx.links[g].keys()].filter((x) => x !== id),
      });
    }
  }
  return out;
}

/** Discourse-type mix of a concept's verses (from the surah study classifier). */
export async function conceptTypeMix(id: string): Promise<Partial<Record<VerseType, number>>> {
  const idx = await getAtlasIndex();
  const mix: Partial<Record<VerseType, number>> = {};
  for (const g of idx.conceptVerses.get(id) ?? []) {
    const { s, a } = idx.verses[g];
    const t = (await getSurahStudy(s)).verses[a - 1].type;
    mix[t] = (mix[t] ?? 0) + 1;
  }
  return mix;
}

/** Concepts of one verse with the words that link it, in taxonomy order. */
export async function verseConcepts(s: number, a: number): Promise<{ id: string; words: number[] }[]> {
  const idx = await getAtlasIndex();
  const m = idx.links[gIndex(idx, s, a)];
  if (!m) return [];
  const order = new Map(ALL_CONCEPTS.map((c, i) => [c.id, i]));
  return [...m].map(([id, words]) => ({ id, words })).sort((x, y) => order.get(x.id)! - order.get(y.id)!);
}

export type Coverage = {
  verses: number;
  linked: number; // verses with at least one concept
  unlinked: number;
  perSurah: { s: number; verses: number; linked: number }[];
  concepts: number;
  emptyConcepts: string[];
  deferred: number;
};
export async function coverage(): Promise<Coverage> {
  const idx = await getAtlasIndex();
  const per = new Map<number, { verses: number; linked: number }>();
  let linked = 0;
  idx.verses.forEach((v, g) => {
    const p = per.get(v.s) ?? { verses: 0, linked: 0 };
    p.verses++;
    if (idx.links[g].size) {
      p.linked++;
      linked++;
    }
    per.set(v.s, p);
  });
  return {
    verses: idx.verses.length,
    linked,
    unlinked: idx.verses.length - linked,
    perSurah: [...per].map(([s, x]) => ({ s, ...x })),
    concepts: ALL_CONCEPTS.length,
    emptyConcepts: ALL_CONCEPTS.filter((c) => !idx.conceptVerses.get(c.id)?.length).map((c) => c.id),
    deferred: CATEGORIES.reduce((n, c) => n + c.deferred.length, 0),
  };
}
