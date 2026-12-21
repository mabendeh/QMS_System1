import { describe, expect, it } from "vitest";
import { getVerses } from "@/lib/quran/data";
import { getPromises, qualitiesOf } from "@/lib/quran/promises";
import { normalizeArabic } from "@/lib/quran/arabic";

describe("divine laws and promises", () => {
  it("finds the well-known verses, each with the words that matched", async () => {
    const p = await getPromises();
    const by = new Map(p.map((x) => [x.key, x]));
    expect(by.get("30:47")?.kinds).toContain("binding");
    expect(by.get("47:7")?.kinds).toContain("condition");
    expect(by.get("14:7")?.kinds).toContain("condition");
    expect(by.get("65:2")?.kinds).toContain("condition");
    expect(by.get("65:3")?.kinds).toContain("condition");
    expect(by.get("13:11")?.kinds).toContain("sunna");
    expect(by.get("2:153")?.kinds).toContain("company");
    expect(by.get("2:195")?.kinds).toContain("love");
    for (const x of p.slice(0, 60)) {
      const v = (await getVerses(x.surah))[x.ayah - 1];
      expect(x.marked.length).toBeGreaterThan(0);
      expect(x.marked.every((i) => i < v.words.length)).toBe(true);
    }
  });

  it("groups whom God loves by quality, the most frequent first", async () => {
    const q = qualitiesOf(await getPromises(), "love");
    expect(q.length).toBeGreaterThan(4);
    expect(q[0].keys.length).toBeGreaterThanOrEqual(q.at(-1)!.keys.length);
    expect(q.some((x) => normalizeArabic(x.shown).includes("محسن"))).toBe(true);
    expect(q.find((x) => normalizeArabic(x.shown).includes("محسن"))!.keys.length).toBeGreaterThanOrEqual(5);
  });
});
