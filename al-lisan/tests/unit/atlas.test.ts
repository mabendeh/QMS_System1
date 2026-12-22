import { describe, expect, it } from "vitest";
import { stripDiacritics } from "@/lib/quran/arabic";
import { getRootIndex } from "@/lib/quran/data";
import { getTokens } from "@/lib/quran/concordance";
import { ALL_CONCEPTS, CATEGORIES } from "@/lib/atlas/taxonomy";
import { conceptPassages, coverage, getAtlasIndex, relatedConcepts, verseConcepts } from "@/lib/atlas/index";

describe("atlas taxonomy", () => {
  it("has unique ids and both names everywhere", () => {
    const ids = ALL_CONCEPTS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    for (const c of [...CATEGORIES, ...ALL_CONCEPTS]) {
      expect(c.name.ar.length).toBeGreaterThan(1);
      expect(c.name.en.length).toBeGreaterThan(1);
    }
    for (const c of ALL_CONCEPTS) expect(c.id.startsWith(c.category + ".")).toBe(true);
  });

  it("every root, lemma and proper noun exists in the corpus", async () => {
    const roots = await getRootIndex();
    const { tokens } = await getTokens();
    const pns = new Set(tokens.filter((t) => t.pos === "PN" && t.lemma).map((t) => stripDiacritics(t.lemma!)));
    const missing: string[] = [];
    for (const c of ALL_CONCEPTS)
      for (const t of c.terms) {
        if ("pn" in t) {
          if (!pns.has(stripDiacritics(t.pn))) missing.push(`${c.id}: PN ${t.pn}`);
          continue;
        }
        const e = roots[t.root];
        if (!e) {
          missing.push(`${c.id}: root ${t.root}`);
          continue;
        }
        const have = new Set(Object.keys(e.lemmas).map(stripDiacritics));
        for (const l of t.lemmas ?? []) if (!have.has(stripDiacritics(l))) missing.push(`${c.id}: ${t.root}/${l}`);
      }
    expect(missing).toEqual([]);
  });
});

describe("atlas index", () => {
  it("covers all 6236 verses and every concept has evidence", async () => {
    const cov = await coverage();
    expect(cov.verses).toBe(6236);
    expect(cov.linked + cov.unlinked).toBe(6236);
    expect(cov.emptyConcepts).toEqual([]);
  });

  it("assigns several topics to one verse (2:282, the debt verse)", async () => {
    const ids = (await verseConcepts(2, 282)).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(["law.debt", "law.testimony"]));
    expect(ids.length).toBeGreaterThan(3);
  });

  it("traces a concept to verses with the matched words (Joseph in surah 12)", async () => {
    const ps = await conceptPassages("stories.joseph", { surah: 12 });
    const vs = ps.flatMap((p) => p.verses);
    expect(vs.length).toBeGreaterThan(20);
    for (const v of vs) expect(v.words.some((w) => w.hit)).toBe(true);
  });

  it("finds Al-Fatiha's topics and links Al-Shams 91:9 to purification", async () => {
    expect((await verseConcepts(1, 1)).length).toBeGreaterThan(0);
    expect((await verseConcepts(91, 9)).map((x) => x.id)).toContain("self.tazkiya");
  });

  it("filters by discourse type and by a second concept", async () => {
    const law = await conceptPassages("law.prayer", { type: "law" });
    expect(law.every((p) => p.verses.every((v) => v.type === "law"))).toBe(true);
    const both = await conceptPassages("law.prayer", { with: "law.zakat" });
    expect(both.flatMap((p) => p.verses).every((v) => v.others.includes("law.zakat"))).toBe(true);
  });

  it("relates prayer and zakat by verse co-occurrence above chance", async () => {
    const rel = await relatedConcepts("law.prayer");
    const z = rel.find((r) => r.id === "law.zakat");
    expect(z).toBeDefined();
    expect(z!.shared).toBeGreaterThan(z!.expected);
    const idx = await getAtlasIndex();
    expect(idx.verses.length).toBe(6236);
  });
});
