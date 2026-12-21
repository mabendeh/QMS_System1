import { describe, expect, it } from "vitest";
import { getSurahStudy } from "@/lib/quran/verse-types";
import { mergeReview } from "@/lib/research/merge";

describe("reviewers' decisions over the computed proposal", () => {
  it("with no review, keeps the computed result and marks nothing as reviewed", async () => {
    const s = await getSurahStudy(91);
    const r = mergeReview(s, [], []);
    expect(r.segments.map((g) => [g.from, g.to, g.type])).toEqual(s.segments.map((g) => [g.from, g.to, g.type]));
    expect(r.segments.every((g) => !g.reviewed)).toBe(true);
    expect(r.verses.every((v) => v.review === null)).toBe(true);
  });

  it("an approved verse kind replaces the computed one and updates the mix; a rejection is flagged", async () => {
    const s = await getSurahStudy(91);
    const r = mergeReview(s, [], [
      { ayah: 8, status: "approved", primary_kind: "self", secondary_kinds: ["guidance", "self"], note: "الإلهام في النفس" },
      { ayah: 12, status: "rejected", primary_kind: null, secondary_kinds: [], note: null },
    ]);
    expect(r.verses[7].type).toBe("self");
    expect(r.verses[7].secondary).toEqual(["guidance"]);
    expect(r.verses[7].review).toBe("approved");
    expect(r.verses[11].review).toBe("rejected");
    expect(r.mix.self).toBe(s.mix.self + (s.verses[7].type === "self" ? 0 : 1));
  });

  it("an approved division replaces the computed passages and leaves the rest computed, with no gap", async () => {
    const s = await getSurahStudy(91);
    const r = mergeReview(s, [{ from_ayah: 1, to_ayah: 10, kind: "self", title_ar: "القسم على فلاح من زكّى نفسه", title_en: null, note: null, version: 2 }], []);
    expect(r.segments[0]).toMatchObject({ from: 1, to: 10, type: "self", reviewed: true });
    expect(r.segments[0].title?.ar).toBe("القسم على فلاح من زكّى نفسه");
    expect(r.segments.at(-1)!.to).toBe(15);
    for (let i = 1; i < r.segments.length; i++) expect(r.segments[i].from).toBe(r.segments[i - 1].to + 1);
    expect(r.segments.slice(1).every((g) => !g.reviewed)).toBe(true);
    expect(r.sectionsVersion).toBe(2);
  });
});
