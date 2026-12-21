import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectPatterns, findEndings, findPhrases, findRefrains, findRootPairs, type Patterns, type PatternVerse } from "@/lib/quran/patterns-build";
import { getPairVerses, getVersePatterns } from "@/lib/quran/patterns";

const v = (key: string, text: string, roots: (string | null)[] = []): PatternVerse => {
  const words = text.split(" ");
  return { key, surah: Number(key.split(":")[0]), words, roots: words.map((_, i) => roots[i] ?? null), text };
};

// Distinct filler words (the detector compares Arabic letters only, so digits would vanish).
const F = ["سس", "شش", "صص", "ضض"];
const G = ["طط", "ظظ", "عع", "غغ"];

describe("pattern detection (synthetic input)", () => {
  it("finds verbatim repeated verses, ignoring diacritics", () => {
    const r = findRefrains([v("1:1", "قَالَ رَبِّ"), v("1:2", "كتب"), v("2:5", "قال ربّ"), v("3:1", "قال ربي")]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: "1-1", count: 2, surahs: 2, verses: ["1:1", "2:5"] });
  });

  it("keeps the longest phrase and drops fragments with the same count", () => {
    const verses = Array.from({ length: 4 }, (_, i) => v(`1:${i + 1}`, `${F[i]} بب تت ثث جج ${G[i]}`));
    const p = findPhrases(verses, { min3: 4, minLong: 4, top: 50 });
    expect(p.map((x) => x.id)).toEqual(["بب-تت-ثث-جج"]);
    expect(p[0]).toMatchObject({ n: 4, count: 4 });
  });

  it("drops the whole chain of fragments, not only the next shorter one", () => {
    const verses = Array.from({ length: 4 }, (_, i) => v(`1:${i + 1}`, `${F[i]} بب تت ثث جج حح ${G[i]}`));
    expect(findPhrases(verses, { min3: 4, minLong: 4, top: 50 }).map((x) => x.id)).toEqual(["بب-تت-ثث-جج-حح"]);
  });

  it("keeps a shorter phrase that is more frequent than the longer one", () => {
    const verses = [
      ...Array.from({ length: 4 }, (_, i) => v(`1:${i + 1}`, `بب تت ثث جج ${F[i]}`)),
      ...Array.from({ length: 4 }, (_, i) => v(`2:${i + 1}`, `${G[i]} بب تت ثث`)),
    ];
    const ids = findPhrases(verses, { min3: 4, minLong: 4, top: 50 }).map((x) => `${x.id}:${x.count}`);
    expect(ids).toContain("بب-تت-ثث:8");
    expect(ids).toContain("بب-تت-ثث-جج:4");
  });

  it("scores root pairs by co-occurrence and respects the minimum", () => {
    const verses = [
      ...Array.from({ length: 3 }, (_, i) => v(`1:${i + 1}`, "x y", ["شمس", "قمر"])),
      v("1:4", "x y", ["شمس", "ارض"]),
      ...Array.from({ length: 6 }, (_, i) => v(`2:${i + 1}`, "x", ["ارض"])),
    ];
    const pairs = findRootPairs(verses, { minShared: 3, top: 10 });
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ a: "شمس", b: "قمر", count: 3, countA: 4, countB: 3 });
    expect(pairs[0].pmi).toBeCloseTo(Math.log2((3 * 10) / (4 * 3)), 2);
  });

  it("counts final letters per surah", () => {
    const e = findEndings([v("1:1", "قال عَلِيمٌ"), v("1:2", "هو حَكِيمٌ"), v("1:3", "هم يعلمون")]);
    expect(e).toEqual([{ surah: 1, verses: 3, top: [{ letter: "م", count: 2 }, { letter: "ن", count: 1 }], share: 0.667 }]);
  });

  it("detectPatterns returns all four kinds", () => {
    expect(Object.keys(detectPatterns([v("1:1", "ا ب ج")]))).toEqual(["refrains", "phrases", "rootPairs", "endings"]);
  });
});

describe("patterns in the real text", () => {
  const p = JSON.parse(readFileSync(path.join(process.cwd(), "data/generated/patterns.json"), "utf8")) as Patterns;

  it("the refrain of surah 55 occurs 31 times, all in that surah", () => {
    const r = p.refrains.find((x) => x.id === "55-13")!;
    expect(r.count).toBe(31);
    expect(r.surahs).toBe(1);
    expect(r.verses.every((k) => k.startsWith("55:"))).toBe(true);
    expect(p.refrains[0].id).toBe("55-13");
  });

  it("77:15 occurs ten times in surah 77 and once in 83:10", () => {
    const r = p.refrains.find((x) => x.id === "77-15")!;
    expect(r.count).toBe(11);
    expect(r.verses.filter((k) => k.startsWith("77:"))).toHaveLength(10);
    expect(r.verses).toContain("83:10");
  });

  it("every refrain and phrase has consistent counts and unique ids", () => {
    for (const r of p.refrains) expect(r.verses.length, r.id).toBe(r.count);
    for (const ph of p.phrases) {
      expect(ph.count, ph.id).toBeGreaterThanOrEqual(ph.verses.length);
      expect(ph.id.split("-").length, ph.id).toBe(ph.n);
    }
    expect(new Set(p.phrases.map((x) => x.id)).size).toBe(p.phrases.length);
    expect(new Set(p.refrains.map((x) => x.id)).size).toBe(p.refrains.length);
  });

  it("endings cover all 114 surahs and every verse", () => {
    expect(p.endings).toHaveLength(114);
    expect(p.endings.reduce((n, e) => n + e.verses, 0)).toBe(6236);
    expect(p.endings.find((e) => e.surah === 54)).toMatchObject({ share: 1, top: [{ letter: "ر", count: 55 }] });
  });

  it("root pair verses contain both roots and match the stored count", async () => {
    const pair = p.rootPairs.find((x) => x.a === "شمس" && x.b === "قمر")!;
    const keys = await getPairVerses(pair);
    expect(keys).toHaveLength(pair.count);
    expect(keys).toContain("36:40");
  });

  it("a verse reports its refrain and phrases", async () => {
    const vp = await getVersePatterns("55:13");
    expect(vp.refrain?.id).toBe("55-13");
    const none = await getVersePatterns("112:1");
    expect(none.refrain).toBeNull();
  });
});
