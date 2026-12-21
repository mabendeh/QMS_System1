import { describe, expect, it } from "vitest";
import { getVerses } from "@/lib/quran/data";
import { classifyVerse, getPassagesOfType, getSurahStudy } from "@/lib/quran/verse-types";
import { checkRoute } from "@/lib/routes";

describe("kinds of discourse", () => {
  it("al-Shams: the oath by the cosmos, the self, then the story of Thamud", async () => {
    const s = await getSurahStudy(91);
    expect(s.segments.map((g) => [g.from, g.to, g.type])).toEqual([[1, 6, "creation"], [7, 10, "self"], [11, 15, "story"]]);
    expect(s.segments[2].names).toContain("ثَمُود");
  });

  it("Yusuf is mostly narrative, al-Baqarah carries legislation, al-Fatiha is not narrative", async () => {
    const y = await getSurahStudy(12);
    expect(y.mix.story / y.verses.length).toBeGreaterThan(0.5);
    const b = await getSurahStudy(2);
    expect(b.mix.law).toBeGreaterThan(30);
    expect(b.verses[182].type).toBe("law"); // 2:183, fasting
    const f = await getSurahStudy(1);
    expect(f.mix.story).toBe(0);
  });

  it("every label shows the words that decided it, and a verse can carry several kinds", async () => {
    const v = (await getVerses(2))[182];
    const c = classifyVerse(v);
    expect(c.triggers.length).toBeGreaterThan(0);
    for (const w of c.triggers) expect(v.text.includes(w.replace(/\s*[ۚۖۗۛۙ]$/u, "")) || w.includes(" ")).toBe(true);
    const multi = (await getSurahStudy(2)).verses.filter((x) => x.secondary.length);
    expect(multi.length).toBeGreaterThan(20);
  });

  it("segments cover the surah exactly, in order", async () => {
    for (const n of [1, 2, 12, 91]) {
      const s = await getSurahStudy(n);
      expect(s.segments[0].from).toBe(1);
      expect(s.segments.at(-1)!.to).toBe(s.verses.length);
      for (let i = 1; i < s.segments.length; i++) expect(s.segments[i].from).toBe(s.segments[i - 1].to + 1);
    }
  });

  it("indexes passages of one kind across the Quran", async () => {
    const story = await getPassagesOfType("story");
    expect(story.some((p) => p.surah === 12)).toBe(true);
    expect(story.every((p) => p.type === "story")).toBe(true);
  });

  it("routes /quran/surahs", () => {
    expect(checkRoute(["quran", "surahs"], { verseCounts: [7], roots: new Set(), particles: new Set(), patterns: new Set() })).toBe("ok");
    expect(checkRoute(["study"], { verseCounts: [7], roots: new Set(), particles: new Set(), patterns: new Set() })).toBe("ok");
  });
});
