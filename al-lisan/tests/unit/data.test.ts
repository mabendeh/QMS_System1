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
    for (const [s, a] of [[1, 1], [2, 255], [114, 6]]) {
      expect((await getVerse(s, a))?.text).toBe(tanzil.get(`${s}:${a}`));
    }
    // verse 1 of other surahs: Tanzil line = basmala heading + " " + verse text, unchanged
    const surahs = await getSurahs();
    expect(`${surahs[95].basmala} ${(await getVerse(96, 1))?.text}`).toBe(tanzil.get("96:1"));
  });
  it("keeps the Tanzil copyright block", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("data/sources/tanzil/quran-uthmani.txt", "utf8")).toContain("CHANGING IT IS NOT ALLOWED");
  });
});

describe("particles index", () => {
  it("counts match the corpus tags and every entry is fully located", async () => {
    const { getParticleIndex, getParticle } = await import("@/lib/quran/data");
    const idx = await getParticleIndex();
    const all = Object.values(idx);
    // 130,030 segments; the particle (P) segments are partitioned exactly across entries.
    const { readFileSync } = await import("node:fs");
    const pLines = readFileSync("data/sources/quranic-arabic-corpus/quran-morphology.txt", "utf8")
      .split("\n").filter((l) => l.split("\t")[2] === "P").length;
    expect(all.reduce((n, e) => n + e.count, 0)).toBe(pLines);
    for (const e of all) expect(e.locs.length).toBe(e.count);
    // Quranic initials: 29 surahs open with them; 42:1 and 42:2 are separate verses -> 30 segments.
    expect(all.filter((e) => e.pos === "INL").reduce((n, e) => n + e.count, 0)).toBe(30);
    expect((await getParticle("INL", "الٓمٓ"))?.lemmaFromForm).toBe(true);
    expect((await getParticle("P", "ب"))?.lemmaFromForm).toBe(false);
  });
});

describe("Tanzil word alignment", () => {
  it("aligns 96:1 word-for-word and keeps pause marks with their word", async () => {
    const v = await getVerse(96, 1);
    expect(v?.tanzilWords).toHaveLength(5);
    expect(v?.tanzilWords?.join(" ")).toBe(v?.text);
  });
  it("falls back to corpus words where the sources split words differently", async () => {
    expect((await getVerse(12, 39))?.tanzilWords).toBeNull(); // spelling differs between the sources
    let fallback = 0;
    for (let s = 1; s <= 114; s++) for (const v of await getVerses(s)) if (!v.tanzilWords) fallback++;
    expect(fallback).toBe(6); // 2:181 8:6 12:39 12:41 13:37 37:130
  });
  it("keeps a leading ۞ with the first word (2:26)", async () => {
    const v = await getVerse(2, 26);
    expect(v?.tanzilWords?.[0].startsWith("۞")).toBe(true);
  });
  it("separates Tanzil's basmala prefix from verse 1 (it is a heading, not part of the verse)", async () => {
    expect((await getVerse(96, 1))?.text.startsWith("ٱقْرَأْ")).toBe(true);
    expect((await getVerse(1, 1))?.text.startsWith("بِسْمِ")).toBe(true);
    const surahs = await getSurahs();
    expect(surahs[0].basmala).toBeNull();
    expect(surahs[8].basmala).toBeNull();
    expect(surahs.filter((s) => s.basmala).length).toBe(112);
    // Tanzil spells the heading differently (with shadda) in 95 and 97; it is kept, not normalized.
    expect(surahs[94].basmala).toBe(surahs[96].basmala);
    expect(surahs[94].basmala).not.toBe(surahs[95].basmala);
  });
});

describe("surah profile", () => {
  it("computes counts and verifiable extremes for Al-Fatihah and Al-Baqarah", async () => {
    const { getSurahProfile } = await import("@/lib/quran/structure");
    const f = await getSurahProfile(1);
    expect(f?.verses).toBe(7);
    expect(f?.words).toBe(29);
    expect(f?.initials).toBeNull();
    const b = await getSurahProfile(2);
    expect(b?.verses).toBe(286);
    expect(b?.longest.ayah).toBe(282); // the debt verse, the longest verse in the Quran
    expect(b?.initials).toBe("الٓمٓ");
    expect(b?.distinctiveRoots.length).toBe(8);
    expect(b?.distinctiveRoots.map((r) => r.root)).toContain("بقر"); // the cow
    const y = await getSurahProfile(12);
    expect(y?.distinctiveRoots[0].root).toBe("قمص"); // Yusuf's shirt
    for (const r of y!.distinctiveRoots) expect(r.ratio).toBeGreaterThan(1);
  });
});
