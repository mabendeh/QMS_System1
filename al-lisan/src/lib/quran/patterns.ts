import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getRootIndex } from "./data";
import type { Patterns, Phrase, Refrain, RootPair } from "./patterns-build";

/**
 * Server-side access to data/generated/patterns.json (built by scripts/build-data.ts with
 * src/lib/quran/patterns-build.ts). These are counts and co-occurrences in the text, nothing more.
 */

let cached: Promise<Patterns> | null = null;
export function getPatterns(): Promise<Patterns> {
  if (!cached) {
    cached = readFile(path.join(process.cwd(), "data/generated/patterns.json"), "utf8")
      .then((s) => JSON.parse(s) as Patterns)
      .catch((err) => {
        cached = null;
        throw new Error(`Quran data file "patterns.json" is missing. Run \`npm run data:build\`. (${(err as Error).message})`);
      });
  }
  return cached;
}

export const pairId = (p: Pick<RootPair, "a" | "b">) => `${p.a}-${p.b}`;

export async function getRefrain(id: string): Promise<Refrain | undefined> {
  return (await getPatterns()).refrains.find((r) => r.id === id);
}

export async function getPhrase(id: string): Promise<Phrase | undefined> {
  return (await getPatterns()).phrases.find((p) => p.id === id);
}

export async function getRootPair(id: string): Promise<RootPair | undefined> {
  return (await getPatterns()).rootPairs.find((p) => pairId(p) === id);
}

const verseOrder = (a: string, b: string) => {
  const [as, aa] = a.split(":").map(Number);
  const [bs, ba] = b.split(":").map(Number);
  return as - bs || aa - ba;
};

/** Verse keys ("s:a") in which both roots occur, in mushaf order. */
export async function getPairVerses(pair: Pick<RootPair, "a" | "b">): Promise<string[]> {
  const index = await getRootIndex();
  const keys = (root: string) => new Set((index[root]?.locs ?? []).map((l) => l.split(":").slice(0, 2).join(":")));
  const b = keys(pair.b);
  return [...keys(pair.a)].filter((k) => b.has(k)).sort(verseOrder);
}

/** The refrain a verse belongs to (if it is repeated verbatim) and the recurring phrases found in it. */
export async function getVersePatterns(key: string, maxPhrases = 6) {
  const p = await getPatterns();
  const refrain = p.refrains.find((r) => r.verses.includes(key)) ?? null;
  const phrases = p.phrases
    .filter((ph) => ph.verses.includes(key))
    .sort((x, y) => y.n - x.n || y.count - x.count)
    .slice(0, maxPhrases);
  return { refrain, phrases };
}
