import { describe, expect, it } from "vitest";
import {
  buildVerseAnalysisTurn,
  parseVerseAnalysis,
  SECTION_CATEGORY,
  SECTION_KEYS,
  VERSE_ANALYSIS_SYSTEM,
} from "@/lib/analysis/verse-analysis";
import { retrieve } from "@/lib/ai/retrieval";

const valid = {
  words: "اقرأ: فعل أمر من الجذر ق ر أ.",
  particles: "الباء في باسم: حرف جر.",
  context: "أول آية في السورة.",
  occasion: { status: "none_known", text: "لا يُعرف سبب نزول خاص." },
  application: "ابدأ عملك باسم الله.",
};

describe("verse analysis", () => {
  it("has the five sections, each with a fixed evidence category", () => {
    expect(SECTION_KEYS).toEqual(["words", "particles", "context", "occasion", "application"]);
    expect(SECTION_CATEGORY.occasion).toBe("hypothesis");
    expect(SECTION_CATEGORY.application).toBe("reflection");
  });

  it("parses a bare JSON reply, a fenced one, and one with stray text", () => {
    const body = JSON.stringify(valid);
    expect(parseVerseAnalysis(body)).toEqual(valid);
    expect(parseVerseAnalysis("```json\n" + body + "\n```")).toEqual(valid);
    expect(parseVerseAnalysis("Here it is:\n" + body + "\nDone.")).toEqual(valid);
  });

  it("rejects replies that are not a complete analysis", () => {
    expect(parseVerseAnalysis("I cannot help with that.")).toBeNull();
    expect(parseVerseAnalysis("{not json}")).toBeNull();
    expect(parseVerseAnalysis(JSON.stringify({ ...valid, application: "" }))).toBeNull();
    expect(parseVerseAnalysis(JSON.stringify({ ...valid, occasion: { status: "invented", text: "x" } }))).toBeNull();
    expect(parseVerseAnalysis(JSON.stringify({ ...valid, context: undefined }))).toBeNull();
  });

  it("the prompt forbids invented narrations and letter symbolism", () => {
    expect(VERSE_ANALYSIS_SYSTEM).toContain("Never invent a narration");
    expect(VERSE_ANALYSIS_SYSTEM).toContain("none_known");
    expect(VERSE_ANALYSIS_SYSTEM).toContain("Do not assign meanings to individual alphabet letters");
  });

  it("builds the request from the verse's real documents", async () => {
    const docs = await retrieve({ question: "", verseKey: "2:255" });
    const turn = buildVerseAnalysisTurn({ verseKey: "2:255", surahName: "البقرة (Al-Baqarah)", revelation: "medinan", locale: "ar", docs });
    expect(turn).toContain('<document id="verse:2:255"');
    expect(turn).toContain('<document id="morph:2:255"');
    expect(turn).toContain('revelation="medinan"');
    expect(turn).toContain("<answer_language>ar</answer_language>");
  });
});
