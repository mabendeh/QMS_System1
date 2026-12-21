/**
 * Builds the app's Quran data files from the verified sources in data/sources.
 *
 *   npm run data:build
 *
 * Inputs:
 *   data/sources/quranic-arabic-corpus/quran-morphology.txt  (Quranic Arabic Corpus v0.4, GPL)
 *   data/sources/surah-metadata/surahs.json                  (names + verse counts, CC BY-SA 4.0)
 *
 * Outputs (git-ignored, regenerated on install/build):
 *   data/generated/surahs.json        surah metadata, verse counts cross-checked against the corpus
 *   data/generated/surah/<n>.json     verses -> words -> morphological segments
 *   data/generated/roots.json         root -> lemmas and every word location using it
 *
 * The script never invents data: if the two sources disagree it fails loudly.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const src = path.join(root, "data/sources");
const out = path.join(root, "data/generated");

type Seg = [form: string, tag: string, features: string];
type Word = { n: number; segs: Seg[] };
type Verse = { a: number; words: Word[] };

type SurahMeta = {
  id: number;
  name: string;
  transliteration: string;
  translation: string;
  type: "meccan" | "medinan";
  total_verses: number;
};

function main() {
  const morph = readFileSync(
    path.join(src, "quranic-arabic-corpus/quran-morphology.txt"),
    "utf8",
  );
  const meta: SurahMeta[] = JSON.parse(
    readFileSync(path.join(src, "surah-metadata/surahs.json"), "utf8"),
  );

  const surahs = new Map<number, Map<number, Map<number, Seg[]>>>();
  const roots = new Map<
    string,
    { count: number; lemmas: Record<string, number>; locs: string[] }
  >();

  let lines = 0;
  for (const line of morph.split("\n")) {
    if (!line.trim()) continue;
    const [loc, form, tag, features] = line.split("\t");
    const parts = loc.split(":").map(Number);
    if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 1)) {
      throw new Error(`Malformed location on line ${lines + 1}: ${loc}`);
    }
    if (!["N", "V", "P"].includes(tag)) {
      throw new Error(`Unknown coarse tag ${tag} at ${loc}`);
    }
    const [s, a, w] = parts;
    lines++;
    if (!surahs.has(s)) surahs.set(s, new Map());
    const verses = surahs.get(s)!;
    if (!verses.has(a)) verses.set(a, new Map());
    const words = verses.get(a)!;
    if (!words.has(w)) words.set(w, []);
    words.get(w)!.push([form, tag, features ?? ""]);

    const feats = (features ?? "").split("|");
    const rootF = feats.find((f) => f.startsWith("ROOT:"));
    if (rootF) {
      const r = rootF.slice(5);
      const lem = feats.find((f) => f.startsWith("LEM:"))?.slice(4) ?? "";
      if (!roots.has(r)) roots.set(r, { count: 0, lemmas: {}, locs: [] });
      const entry = roots.get(r)!;
      const wordLoc = `${s}:${a}:${w}`;
      if (entry.locs[entry.locs.length - 1] !== wordLoc) {
        entry.locs.push(wordLoc);
        entry.count++;
      }
      if (lem) entry.lemmas[lem] = (entry.lemmas[lem] ?? 0) + 1;
    }
  }

  // Cross-check metadata against the corpus.
  if (meta.length !== 114 || surahs.size !== 114) {
    throw new Error(`Expected 114 surahs; metadata=${meta.length} corpus=${surahs.size}`);
  }
  let totalVerses = 0;
  for (const m of meta) {
    const verses = surahs.get(m.id);
    if (!verses) throw new Error(`Surah ${m.id} missing from corpus`);
    if (verses.size !== m.total_verses) {
      throw new Error(
        `Verse count mismatch for surah ${m.id}: metadata=${m.total_verses} corpus=${verses.size}`,
      );
    }
    totalVerses += verses.size;
  }
  if (totalVerses !== 6236) throw new Error(`Expected 6236 verses, got ${totalVerses}`);

  mkdirSync(path.join(out, "surah"), { recursive: true });
  writeFileSync(
    path.join(out, "surahs.json"),
    JSON.stringify(
      meta.map((m) => ({
        number: m.id,
        nameAr: m.name,
        transliteration: m.transliteration,
        nameEn: m.translation,
        revelation: m.type,
        verses: m.total_verses,
      })),
    ),
  );

  for (const [s, verses] of surahs) {
    const list: Verse[] = [...verses.entries()]
      .sort((x, y) => x[0] - y[0])
      .map(([a, words]) => ({
        a,
        words: [...words.entries()]
          .sort((x, y) => x[0] - y[0])
          .map(([n, segs]) => ({ n, segs })),
      }));
    writeFileSync(path.join(out, "surah", `${s}.json`), JSON.stringify(list));
  }

  writeFileSync(path.join(out, "roots.json"), JSON.stringify(Object.fromEntries(roots)));

  console.log(
    `data:build ok — ${lines} segments, ${surahs.size} surahs, ${totalVerses} verses, ${roots.size} roots`,
  );
}

if (!existsSync(path.join(src, "quranic-arabic-corpus/quran-morphology.txt"))) {
  console.error("Missing corpus source file. See data/sources/quranic-arabic-corpus/NOTICE.md");
  process.exit(1);
}
main();
