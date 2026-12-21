import { describe, expect, it } from "vitest";
import { getRoot, getSurahs, getVerse, getVerses, search } from "@/lib/quran/data";
import { getRelatedVerses } from "@/lib/quran/related";

// Runs against data/generated (npm run data:build), i.e. the real QAC + metadata sources.
describe("generated Quran data", () => {
  it("has 114 surahs and 6,236 verses", async () => {
    const surahs = await getSurahs();
    expect(surahs).toHaveLength(114);
    expect(surahs.reduce((n, s) => n + s.verses, 0)).toBe(6236);
    expect(surahs[95].nameAr).toBe("العلق");
  });
  it("96:1 has five words", async () => {
    const v = await getVerse(96, 1);
    expect(v?.words).toHaveLength(5);
    expect((await getVerses(96))).toHaveLength(19);
  });
  it("root قرأ occurs 88 times (matches the Quranic Arabic Corpus)", async () => {
    expect((await getRoot("قرأ"))?.count).toBe(88);
  });
});

describe("search", () => {
  it("resolves a verse reference", async () => {
    expect((await search("96:1"))[0]).toEqual({ kind: "verse", surah: 96, ayah: 1 });
  });
  it("finds a surah by number or name", async () => {
    expect(await search("96")).toContainEqual({ kind: "surah", surah: 96 });
    expect(await search("العلق")).toContainEqual({ kind: "surah", surah: 96 });
  });
  it("finds a root", async () => {
    expect(await search("قرأ")).toContainEqual({ kind: "root", root: "قرأ", count: 88 });
  });
  it("matches undiacritized Arabic text", async () => {
    const r = await search("اقرا باسم ربك");
    expect(r.some((x) => x.kind === "text" && x.surah === 96 && x.ayah === 1)).toBe(true);
  });
  it("returns nothing for an empty query", async () => expect(await search("  ")).toEqual([]));
});

describe("related verses", () => {
  it("returns verses sharing at least two roots with 96:1", async () => {
    const rel = await getRelatedVerses(96, 1);
    expect(rel.length).toBeGreaterThan(0);
    for (const r of rel) expect(r.sharedRoots.length).toBeGreaterThanOrEqual(2);
    expect(rel.find((r) => r.key === "96:1")).toBeUndefined();
  });
});

describe("Tanzil text (verbatim)", () => {
  it("verse text is byte-identical to the Tanzil source file", async () => {
    const { readFileSync } = await import("node:fs");
    const lines = readFileSync("data/sources/tanzil/quran-uthmani.txt", "utf8").split("\n");
    const tanzil = new Map(lines.filter((l) => /^\d+\|\d+\|/.test(l)).map((l) => {
      const [s, a, ...t] = l.split("|");
      return [`${s}:${a}`, t.join("|")];
    }));
    for (const [s, a] of [[1, 1], [2, 255], [96, 1], [114, 6]]) {
      expect((await getVerse(s, a))?.text).toBe(tanzil.get(`${s}:${a}`));
    }
  });
  it("keeps the Tanzil copyright block", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("data/sources/tanzil/quran-uthmani.txt", "utf8")).toContain("CHANGING IT IS NOT ALLOWED");
  });
});
