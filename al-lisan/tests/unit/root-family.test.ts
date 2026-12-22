import { describe, expect, it } from "vitest";
import { getRootFamily } from "@/lib/quran/root-family";

describe("root family", () => {
  it("groups رحم by class and sums to the root's count", async () => {
    const f = (await getRootFamily("رحم"))!;
    const total = f.groups.reduce((n, g) => n + g.count, 0);
    expect(total).toBe(f.meccan + f.medinan);
    expect(f.groups.some((g) => g.cls === "verb")).toBe(true);
    const lemmas = f.groups.flatMap((g) => g.lemmas.map((l) => l.lemma.replace(/[\u064B-\u0652\u0670]/g, "")));
    expect(lemmas).toContain("رحيم");
    expect(f.surahs).toBeGreaterThan(50);
  });

  it("separates verb forms of علم (I and II at least)", async () => {
    const f = (await getRootFamily("علم"))!;
    const vfs = f.groups.filter((g) => g.cls === "verb").map((g) => g.vf);
    expect(vfs).toContain("1");
    expect(vfs).toContain("2");
    expect(f.groups.find((g) => g.cls === "verb" && g.vf === "2")!.pattern).toBe("فَعَّلَ");
  });

  it("returns null for an unknown root", async () => {
    expect(await getRootFamily("xyz")).toBeNull();
  });
});
