import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalizeArabic } from "./arabic";
import { parseWord, type ParsedWord } from "./morphology";
import type { ParticleEntry, RawVerse, RootEntry, SurahMeta } from "./types";

/**
 * Server-side access to the generated Quran data (see scripts/build-data.ts).
 * Files are read once per server instance and memoized.
 */

const DATA_DIR = path.join(process.cwd(), "data/generated");

const cache = new Map<string, Promise<unknown>>();
function loadJson<T>(rel: string): Promise<T> {
  if (!cache.has(rel)) {
    cache.set(
      rel,
      readFile(path.join(DATA_DIR, rel), "utf8")
        .then((s) => JSON.parse(s) as T)
        .catch((err) => {
          cache.delete(rel);
          throw new Error(
            `Quran data file "${rel}" is missing. Run \`npm run data:build\`. (${(err as Error).message})`,
          );
        }),
    );
  }
  return cache.get(rel) as Promise<T>;
}

export const getSurahs = () => loadJson<SurahMeta[]>("surahs.json");

export async function getSurah(n: number): Promise<SurahMeta | undefined> {
  if (!Number.isInteger(n) || n < 1 || n > 114) return undefined;
  return (await getSurahs())[n - 1];
}

async function getRawVerses(surah: number) {
  return loadJson<RawVerse[]>(`surah/${surah}.json`);
}

export type Verse = {
  surah: number;
  ayah: number;
  key: string;
  /** Tanzil Uthmani text, verbatim (display whole verses with this). */
  text: string;
  words: ParsedWord[];
  /**
   * Tanzil's own words aligned 1:1 with `words` (pause marks kept with the word before them),
   * or null when the two sources do not align for this verse; then display `words[i].text`.
   */
  tanzilWords: string[] | null;
};

const letters = (s: string) => normalizeArabic(s).replace(/[^\u0621-\u064A]/g, "");

/** Strict alignment: same word count and identical letter skeleton for every word. */
export function alignTanzilWords(text: string, corpusWords: string[]): string[] | null {
  const tokens: string[] = [];
  let lead = ""; // marks before the first word (e.g. ۞ rubʿ al-ḥizb) stay with that word
  for (const tok of text.split(" ")) {
    if (!tok) continue;
    if (/[\u0621-\u064A]/.test(tok)) {
      tokens.push(lead + tok);
      lead = "";
    } else if (tokens.length === 0) lead += `${tok} `;
    else tokens[tokens.length - 1] += ` ${tok}`; // pause/sajdah marks stay with the preceding word
  }
  if (lead) return null;
  if (tokens.length !== corpusWords.length) return null;
  for (let i = 0; i < tokens.length; i++) if (letters(tokens[i]) !== letters(corpusWords[i])) return null;
  return tokens;
}

function toVerse(surah: number, v: RawVerse): Verse {
  const words = v.words.map((w) => parseWord(`${surah}:${v.a}:${w.n}`, w.segs));
  return {
    surah,
    ayah: v.a,
    key: `${surah}:${v.a}`,
    text: v.t,
    words,
    tanzilWords: alignTanzilWords(v.t, words.map((w) => w.text)),
  };
}

const parsed = new Map<number, Promise<Verse[]>>();

/** All verses of a surah, parsed once per process (the data never changes). Treat the result as read-only. */
export async function getVerses(surah: number): Promise<Verse[]> {
  const meta = await getSurah(surah);
  if (!meta) return [];
  if (!parsed.has(surah)) {
    parsed.set(
      surah,
      getRawVerses(surah).then(
        (raw) => raw.map((v) => toVerse(surah, v)),
        (err) => {
          parsed.delete(surah);
          throw err;
        },
      ),
    );
  }
  return parsed.get(surah)!;
}

export async function getVerse(surah: number, ayah: number): Promise<Verse | undefined> {
  const meta = await getSurah(surah);
  if (!meta || !Number.isInteger(ayah) || ayah < 1 || ayah > meta.verses) return undefined;
  return (await getVerses(surah))[ayah - 1];
}

/** The verse before/after in mushaf order (crossing surah boundaries). */
export async function getAdjacentKeys(surah: number, ayah: number) {
  const surahs = await getSurahs();
  const meta = surahs[surah - 1];
  let prev: { surah: number; ayah: number } | null = null;
  let next: { surah: number; ayah: number } | null = null;
  if (ayah > 1) prev = { surah, ayah: ayah - 1 };
  else if (surah > 1) prev = { surah: surah - 1, ayah: surahs[surah - 2].verses };
  if (ayah < meta.verses) next = { surah, ayah: ayah + 1 };
  else if (surah < 114) next = { surah: surah + 1, ayah: 1 };
  return { prev, next };
}

export async function getWord(location: string): Promise<ParsedWord | undefined> {
  const [s, a, w] = location.split(":").map(Number);
  const verse = await getVerse(s, a);
  return verse?.words.find((x) => x.location === `${s}:${a}:${w}`);
}

export const getRootIndex = () => loadJson<Record<string, RootEntry>>("roots.json");

export async function getRoot(root: string): Promise<RootEntry | undefined> {
  return (await getRootIndex())[root];
}

export const getParticleIndex = () => loadJson<Record<string, ParticleEntry>>("particles.json");

export async function getParticle(pos: string, lemma: string): Promise<ParticleEntry | undefined> {
  return (await getParticleIndex())[`${pos}|${lemma}`];
}

/** Resolve "s:a:w" locations to words with their verse keys (for occurrence lists). */
export async function resolveLocations(locs: string[]) {
  const out: { location: string; verseKey: string; word: ParsedWord; verseText: string }[] = [];
  const bySurah = new Map<number, string[]>();
  for (const l of locs) {
    const s = Number(l.split(":")[0]);
    if (!bySurah.has(s)) bySurah.set(s, []);
    bySurah.get(s)!.push(l);
  }
  for (const [s, list] of bySurah) {
    const raw = await getRawVerses(s);
    for (const l of list) {
      const [, a, w] = l.split(":").map(Number);
      const verse = toVerse(s, raw[a - 1]);
      const word = verse.words[w - 1];
      if (word) out.push({ location: l, verseKey: verse.key, word, verseText: verse.text });
    }
  }
  return out;
}

// ---------- Search ----------

type IndexedVerse = { surah: number; ayah: number; norm: string; normWords: string[] };
let searchIndex: Promise<IndexedVerse[]> | null = null;

function getSearchIndex() {
  if (!searchIndex) {
    searchIndex = (async () => {
      const all: IndexedVerse[] = [];
      for (let s = 1; s <= 114; s++) {
        for (const v of await getRawVerses(s)) {
          const words = v.words.map((w) => normalizeArabic(w.segs.map((g) => g[0]).join("")));
          all.push({ surah: s, ayah: v.a, norm: words.join(" "), normWords: words });
        }
      }
      return all;
    })();
  }
  return searchIndex;
}

export type SearchResult =
  | { kind: "verse"; surah: number; ayah: number }
  | { kind: "surah"; surah: number }
  | { kind: "root"; root: string; count: number }
  | { kind: "text"; surah: number; ayah: number; matchedWords: number[] };

/**
 * Search by "2:255" reference, surah number/name, Arabic root (3–4 letters), or
 * Arabic word/phrase (diacritics-insensitive).
 */
export async function search(q: string, limit = 50): Promise<SearchResult[]> {
  const query = q.trim();
  if (!query) return [];
  const results: SearchResult[] = [];
  const surahs = await getSurahs();

  const ref = query.match(/^(\d{1,3})\s*[:：.]\s*(\d{1,3})$/);
  if (ref) {
    const s = Number(ref[1]);
    const a = Number(ref[2]);
    if (surahs[s - 1] && a >= 1 && a <= surahs[s - 1].verses) {
      results.push({ kind: "verse", surah: s, ayah: a });
    }
    return results;
  }
  if (/^\d{1,3}$/.test(query)) {
    const s = Number(query);
    if (surahs[s - 1]) results.push({ kind: "surah", surah: s });
    return results;
  }

  const lower = query.toLowerCase();
  const nq = normalizeArabic(query);
  for (const m of surahs) {
    if (
      m.transliteration.toLowerCase().includes(lower) ||
      m.nameEn.toLowerCase().includes(lower) ||
      (nq && normalizeArabic(m.nameAr) === nq)
    ) {
      results.push({ kind: "surah", surah: m.number });
    }
  }
  if (!nq) return results.slice(0, limit);

  const roots = await getRootIndex();
  const rootKey = nq.replace(/\s/g, "");
  for (const [r, e] of Object.entries(roots)) {
    if (normalizeArabic(r) === rootKey) results.push({ kind: "root", root: r, count: e.count });
  }

  const index = await getSearchIndex();
  const phrase = nq.split(" ");
  for (const v of index) {
    if (!v.norm.includes(nq)) continue;
    const matched: number[] = [];
    v.normWords.forEach((w, i) => {
      if (phrase.length === 1 ? w.includes(nq) : phrase.includes(w)) matched.push(i + 1);
    });
    results.push({ kind: "text", surah: v.surah, ayah: v.ayah, matchedWords: matched });
    if (results.length >= limit) break;
  }
  return results;
}
