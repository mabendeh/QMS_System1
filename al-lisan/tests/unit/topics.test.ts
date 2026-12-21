import { describe, expect, it } from "vitest";
import { getRootIndex, getVerses } from "@/lib/quran/data";
import { getTopic, sameLemma, TOPICS } from "@/lib/quran/topics";

describe("life topics", () => {
  it("every topic term is a real root, and every named lemma exists under it", async () => {
    const idx = await getRootIndex();
    const bad: string[] = [];
    for (const t of TOPICS)
      for (const term of t.terms) {
        const e = idx[term.root];
        if (!e) bad.push(`${t.id}: root ${term.root}`);
        for (const l of term.lemmas ?? []) if (e && !Object.keys(e.lemmas).some((x) => sameLemma(x, l))) bad.push(`${t.id}: ${term.root} ${l} (has ${Object.keys(e.lemmas).join(" ")})`);
      }
    expect(bad).toEqual([]);
  });

  it("lists only verses that really contain the topic's words", async () => {
    for (const id of ["patience", "parents", "trust"]) {
      const r = (await getTopic(id))!;
      expect(r.verses.length).toBeGreaterThan(5);
      for (const v of r.verses.slice(0, 15)) {
        expect((await getVerses(v.surah))[v.ayah - 1].text).toBe(v.text);
        expect(v.words.some((w) => w.hit)).toBe(true);
      }
    }
    expect((await getTopic("patience"))!.verses.map((v) => v.key)).toContain("2:153");
    expect((await getTopic("parents"))!.verses.map((v) => v.key)).toContain("17:23");
    expect(getTopic("nope")).toBeNull();
  });
});
