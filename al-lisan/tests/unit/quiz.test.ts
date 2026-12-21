import { describe, expect, it } from "vitest";
import { buildRootQuiz, QUIZ_LENGTH, scoreQuiz } from "@/lib/learn/quiz";
import { getWord } from "@/lib/quran/data";

describe("root quiz", () => {
  it("is deterministic for (surah, seed) and differs across seeds", async () => {
    const a = await buildRootQuiz(2, 7);
    const b = await buildRootQuiz(2, 7);
    const c = await buildRootQuiz(2, 8);
    expect(a).toEqual(b);
    expect(a!.questions.map((q) => q.location)).not.toEqual(c!.questions.map((q) => q.location));
  });

  it("every answer is the corpus root of the asked word, with four distinct options", async () => {
    for (const surah of [1, 2, 96, 108, 112]) {
      const quiz = (await buildRootQuiz(surah, 3))!;
      expect(quiz.questions.length).toBeGreaterThan(0);
      expect(quiz.questions.length).toBeLessThanOrEqual(QUIZ_LENGTH);
      expect(new Set(quiz.answers).size).toBe(quiz.answers.length); // no root asked twice
      for (const [i, q] of quiz.questions.entries()) {
        expect((await getWord(q.location))?.root).toBe(quiz.answers[i]);
        expect(q.options).toContain(quiz.answers[i]);
        expect(new Set(q.options).size).toBe(4);
        expect(q.verseWords[q.wordIndex - 1]).toBe(q.word);
      }
    }
  });

  it("scores answers on the server side", async () => {
    const quiz = (await buildRootQuiz(96, 1))!;
    const given = quiz.answers.map((a, i) => (i === 0 ? "خطأ" : a));
    const r = scoreQuiz(quiz, given);
    expect(r.total).toBe(quiz.questions.length);
    expect(r.score).toBe(r.total - 1);
    expect(r.results[0]).toMatchObject({ ok: false, correct: quiz.answers[0] });
    expect(scoreQuiz(quiz, []).score).toBe(0);
  });

  it("returns null for an unknown surah", async () => expect(await buildRootQuiz(115, 1)).toBeNull());
});
