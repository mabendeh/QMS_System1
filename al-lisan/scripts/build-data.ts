/**
 * Builds the app's Quran data files from the verified sources in data/sources.
 *
 *   npm run data:build
 *
 * Inputs:
 *   data/sources/quranic-arabic-corpus/quran-morphology.txt  (Quranic Arabic Corpus v0.4, GPL)
 *   data/sources/surah-metadata/surahs.json                  (names + verse counts, CC BY-SA 4.0)
 *   data/sources/tanzil/quran-uthmani.txt                    (Tanzil Uthmani text v1.1, CC BY 3.0, verbatim)
 *
 * Outputs (git-ignored, regenerated on install/build):
 *   data/generated/surahs.json        surah metadata, verse counts cross-checked against the corpus
 *   data/generated/surah/<n>.json     verses (Tanzil text, verbatim) -> words -> morphological segments
 *   data/generated/roots.json         root -> lemmas and every word location using it
 *   data/generated/patterns.json      refrains, recurring phrases, root pairs, verse endings (computed)
 *   data/generated/particles.json     "<POS>|<lemma>" -> forms and every word location (coarse tag P)
 *
 * The script never invents data: if the two sources disagree it fails loudly.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { detectPatterns, type PatternVerse } from "../src/lib/quran/patterns-build";

const root = process.cwd();
const src = path.join(root, "data/sources");
const out = path.join(root, "data/generated");

type Seg = [form: string, tag: string, features: string];
type Word = { n: number; segs: Seg[] };
type Verse = { a: number; t: string; words: Word[] };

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

  // Tanzil text: "sura|aya|text" lines, then a commented copyright block. Used verbatim.
  const tanzil = new Map<string, string>();
  for (const line of readFileSync(path.join(src, "tanzil/quran-uthmani.txt"), "utf8").split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    const text = rest.join("|").replace(/\r$/, "");
    if (!/^\d+$/.test(s) || !/^\d+$/.test(a) || !text) throw new Error(`Malformed Tanzil line: ${line.slice(0, 40)}`);
    tanzil.set(`${s}:${a}`, text);
  }
  if (tanzil.size !== 6236) throw new Error(`Expected 6236 Tanzil verses, got ${tanzil.size}`);
  // Tanzil's text file prefixes the basmala to verse 1 of every surah except 1 and 9, where it is a
  // heading, not part of the verse. Split it off by whole words (no character is altered), keep Tanzil's
  // own spelling of it per surah (e.g. بِّسْمِ in 95 and 97), and fail if it is not exactly there.
  const skeleton = (x: string) => x.replace(/\u0671/g, "\u0627").replace(/[^\u0621-\u064A]/g, "");
  const basmalaSkeleton = skeleton(tanzil.get("1:1")!);
  const headings = new Map<number, string>();
  for (let s = 2; s <= 114; s++) {
    if (s === 9) continue;
    const words = tanzil.get(`${s}:1`)!.split(" ");
    const head = words.slice(0, 4).join(" ");
    if (skeleton(head) !== basmalaSkeleton || words.length < 5)
      throw new Error(`Expected the Tanzil basmala prefix on ${s}:1`);
    headings.set(s, head);
    tanzil.set(`${s}:1`, words.slice(4).join(" "));
  }
  if (skeleton(tanzil.get("9:1")!).startsWith(basmalaSkeleton)) throw new Error("Unexpected basmala on 9:1");
  if (headings.size !== 112) throw new Error(`Expected 112 basmala headings, got ${headings.size}`);

  const surahs = new Map<number, Map<number, Map<number, Seg[]>>>();
  const roots = new Map<
    string,
    { count: number; lemmas: Record<string, number>; locs: string[] }
  >();

  const particles = new Map<string, { pos: string; lemma: string; lemmaFromForm: boolean; count: number; forms: Record<string, number>; locs: string[] }>();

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
    if (tag === "P") {
      // For particles the first feature is the part-of-speech tag (corpus tagset).
      const pos = feats[0];
      // Some particles carry no lemma in the corpus (Quranic initials INL, addressee marker ADDR):
      // those are keyed by their written form and flagged, never given an invented lemma.
      const corpusLemma = feats.find((f) => f.startsWith("LEM:"))?.slice(4);
      const lem = corpusLemma ?? form;
      if (!pos || !lem) throw new Error(`Particle without POS at ${loc}`);
      const key = `${pos}|${lem}`;
      if (!particles.has(key))
        particles.set(key, { pos, lemma: lem, lemmaFromForm: !corpusLemma, count: 0, forms: {}, locs: [] });
      const e = particles.get(key)!;
      e.count++;
      e.forms[form] = (e.forms[form] ?? 0) + 1;
      e.locs.push(`${s}:${a}:${w}`);
    }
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
  for (const [s, verses] of surahs)
    for (const a of verses.keys())
      if (!tanzil.has(`${s}:${a}`)) throw new Error(`Verse ${s}:${a} is in the corpus but not in the Tanzil text`);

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
        basmala: headings.get(m.id) ?? null, // Tanzil's heading text; null for 1 (verse 1:1) and 9
      })),
    ),
  );

  for (const [s, verses] of surahs) {
    const list: Verse[] = [...verses.entries()]
      .sort((x, y) => x[0] - y[0])
      .map(([a, words]) => ({
        a,
        t: tanzil.get(`${s}:${a}`)!,
        words: [...words.entries()]
          .sort((x, y) => x[0] - y[0])
          .map(([n, segs]) => ({ n, segs })),
      }));
    writeFileSync(path.join(out, "surah", `${s}.json`), JSON.stringify(list));
  }

  writeFileSync(path.join(out, "roots.json"), JSON.stringify(Object.fromEntries(roots)));
  writeFileSync(path.join(out, "particles.json"), JSON.stringify(Object.fromEntries(particles)));

  // Patterns: computed mechanically from the same data (see src/lib/quran/patterns-build.ts).
  const patternVerses: PatternVerse[] = [];
  for (const s of [...surahs.keys()].sort((x, y) => x - y)) {
    const verses = surahs.get(s)!;
    for (const a of [...verses.keys()].sort((x, y) => x - y)) {
      const words = [...verses.get(a)!.entries()].sort((x, y) => x[0] - y[0]).map(([, segs]) => segs);
      patternVerses.push({
        key: `${s}:${a}`,
        surah: s,
        words: words.map((segs) => segs.map((g) => g[0]).join("")),
        roots: words.map((segs) => segs.map((g) => g[2].split("|").find((f) => f.startsWith("ROOT:"))?.slice(5)).find(Boolean) ?? null),
        text: tanzil.get(`${s}:${a}`)!,
      });
    }
  }
  const patterns = detectPatterns(patternVerses);
  writeFileSync(path.join(out, "patterns.json"), JSON.stringify(patterns));

  console.log(
    `data:build ok — ${lines} segments, ${surahs.size} surahs, ${totalVerses} verses, ${roots.size} roots, ${particles.size} particles, ${patterns.refrains.length} refrains, ${patterns.phrases.length} phrases`,
  );
}

if (!existsSync(path.join(src, "quranic-arabic-corpus/quran-morphology.txt"))) {
  console.error("Missing corpus source file. See data/sources/quranic-arabic-corpus/NOTICE.md");
  process.exit(1);
}
main();
