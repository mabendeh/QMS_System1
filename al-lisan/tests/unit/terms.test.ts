import { describe, expect, it } from "vitest";
import { compareTerms, getOccurrences, getPair, matchesTerm, PAIRS, termFromInput } from "@/lib/quran/terms";
import { getVerses } from "@/lib/quran/data";

describe("term comparison (non-synonymy evidence)", () => {
  it("counts a term at lemma level and every occurrence is really that word", async () => {
    const kitab = getPair("kitab-quran")!;
    const a = await getOccurrences(kitab.a);
    const b = await getOccurrences(kitab.b);
    expect(a).toHaveLength(260);
    expect(b).toHaveLength(70);
    for (const o of [...a.slice(0, 40), ...b]) {
      const w = (await getVerses(o.surah))[o.ayah - 1].words[o.position - 1];
      expect(w.text).toBe(o.word);
      expect(matchesTerm(o === a[0] || a.includes(o) ? kitab.a : kitab.b, w.root, w.lemma)).toBe(true);
    }
  });

  it("separates two terms that share one root (الرحمن / الرحيم)", async () => {
    const c = (await compareTerms(getPair("rahman-rahim")!.a, getPair("rahman-rahim")!.b))!;
    expect(c.a.count).toBe(57);
    expect(c.b.count).toBe(116);
    // 1:1, 1:3, 2:163, 27:30, 41:2, 59:22 set the two side by side.
    expect(c.together.map((t) => t.key)).toEqual(expect.arrayContaining(["1:1", "1:3", "2:163", "27:30", "59:22"]));
    for (const t of c.together) {
      const v = (await getVerses(t.surah))[t.ayah - 1];
      expect(v.text).toBe(t.text);
      expect(v.words[t.a - 1].lemma).not.toBe(v.words[t.b - 1].lemma);
    }
  });

  it("every preset pair resolves, and its numbers add up", { timeout: 60000 }, async () => {
    for (const p of PAIRS) {
      const c = await compareTerms(p.a, p.b);
      expect(c, p.id).not.toBeNull();
      for (const side of [c!.a, c!.b]) {
        expect(side.count, p.id).toBeGreaterThan(0);
        expect(side.meccan + side.medinan, p.id).toBe(side.verses);
        expect(new Set(side.occurrences.map((o) => o.key)).size, p.id).toBe(side.verses);
        expect(side.forms.reduce((n, f) => n + f.count, 0), p.id).toBe(side.count);
      }
      expect(c!.together.every((t) => c!.a.occurrences.some((o) => o.key === t.key) && c!.b.occurrences.some((o) => o.key === t.key))).toBe(true);
    }
  });

  it("النبي and الرسول: known counts, and the verses where both occur", async () => {
    const p = getPair("nabi-rasul")!;
    const c = (await compareTerms(p.a, p.b))!;
    expect(c.a.count).toBe(75);
    expect(c.b.count).toBe(332);
    expect(c.together.map((t) => t.key)).toEqual(expect.arrayContaining(["7:157", "19:51", "33:40"]));
  });

  it("resolves free input: a root, a spaced root, a lemma with the article", async () => {
    expect((await termFromInput("ق ل ب"))?.root).toBe("قلب");
    expect((await termFromInput("فأد"))?.root).toBe("فأد");
    expect(await termFromInput("القرآن")).toMatchObject({ root: "قرأ", lemmas: ["قُرْءان"] });
    expect(await termFromInput("zzz")).toBeNull();
    expect(await termFromInput("")).toBeNull();
  });
});
