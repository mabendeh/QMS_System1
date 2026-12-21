import { describe, expect, it } from "vitest";
import { describeSegment, parseSegment, parseWord, spacedRoot } from "@/lib/quran/morphology";

// Rows copied verbatim from data/sources/quranic-arabic-corpus/quran-morphology.txt (96:1).
describe("QAC morphology parsing", () => {
  it("96:1:1 ٱقْرَأْ — imperative, form I, root قرأ, 2nd person masc. singular", () => {
    const w = parseWord("96:1:1", [["ٱقْرَأْ", "V", "IMPV|VF:1|ROOT:قرأ|LEM:قَرَأَ|2MS"]]);
    expect(w.root).toBe("قرأ");
    expect(w.lemma).toBe("قَرَأَ");
    const s = w.stem;
    expect(s.pos).toBe("V");
    expect(s.aspect?.en).toMatch(/imperative/i);
    expect(s.verbForm?.roman).toBe("I");
    expect(s.person?.en).toMatch(/2/);
    expect(s.gender?.en).toMatch(/masc/i);
    expect(s.number?.en).toMatch(/singular/i);
    expect(s.unknown).toEqual([]);
  });

  it("96:1:2 بِٱسْمِ — bare 'P' is a preposition, not a plural marker", () => {
    const w = parseWord("96:1:2", [
      ["بِ", "P", "P|PREF|LEM:ب"],
      ["ٱسْمِ", "N", "ROOT:سمو|LEM:اسْم|M|GEN"],
    ]);
    const [prep, noun] = w.segments;
    expect(prep.isPrefix).toBe(true);
    expect(prep.number).toBeUndefined();
    expect(prep.unknown).toEqual([]);
    expect(w.stem).toBe(noun);
    expect(noun.case?.en).toMatch(/genitive/i);
    expect(w.root).toBe("سمو");
    expect(w.text).toBe("بِٱسْمِ");
  });

  it("96:1:3 رَبِّكَ — stem then attached pronoun suffix", () => {
    const w = parseWord("96:1:3", [
      ["رَبِّ", "N", "ROOT:ربب|LEM:رَبّ|M|GEN"],
      ["كَ", "N", "PRON|SUFF|2MS"],
    ]);
    expect(w.stem.form).toBe("رَبِّ");
    expect(w.segments[1].isSuffix).toBe(true);
    expect(w.segments[1].pos).toBe("PRON");
  });

  it("ACC on a particle is the accusative particle (inna family), on a noun it is case", () => {
    expect(parseSegment(["إِنَّ", "P", "ACC|LEM:إِنّ|FAM:إِنّ"]).pos).toBe("ACC");
    expect(parseSegment(["كِتَٰبًا", "N", "ROOT:كتب|LEM:كِتٰب|M|INDEF|ACC"]).case?.en).toMatch(/accusative/i);
  });

  it("labels the imperative lām and the particle of cause (not 'preposition')", () => {
    const lam = parseSegment(["لِ", "P", "IMPV|PREF|LEM:لِ"]);
    expect(lam.pos).toBe("IMPV");
    expect(lam.aspect).toBeUndefined();
    expect(parseSegment(["فَ", "P", "CAUS|PREF|LEM:ف"]).pos).toBe("CAUS");
  });

  it("every particle tag in the corpus has a glossary entry", async () => {
    const { readFileSync } = await import("node:fs");
    const unknown = new Set<string>();
    for (const line of readFileSync("data/sources/quranic-arabic-corpus/quran-morphology.txt", "utf8").split("\n")) {
      const [, form, tag, feats] = line.split("\t");
      if (tag !== "P") continue;
      const seg = parseSegment([form, tag, feats]);
      if (seg.pos === "P" && !feats.split("|").includes("P")) unknown.add(feats.split("|")[0]);
      seg.unknown.forEach((u) => unknown.add(u));
    }
    expect([...unknown]).toEqual([]);
  });

  it("keeps unknown feature codes visible instead of dropping them", () => {
    expect(parseSegment(["x", "N", "ROOT:abc|ZZZ"]).unknown).toEqual(["ZZZ"]);
  });

  it("describes segments in both languages", () => {
    const s = parseSegment(["خَلَقَ", "V", "PERF|VF:1|ROOT:خلق|LEM:خَلَقَ|3MS"]);
    expect(describeSegment(s, "en")).toMatch(/perfect/i);
    expect(describeSegment(s, "ar")).toMatch(/ماض/);
    expect(spacedRoot("خلق")).toBe("خ ل ق");
  });
});
