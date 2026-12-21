import "server-only";
import { getRootIndex, getVerses } from "@/lib/quran/data";

/**
 * Root quiz, generated only from Quranic Arabic Corpus data: "which root is this word built on?".
 * A quiz is fully determined by (surah, seed), so the server can rebuild it to score answers;
 * correct answers are never sent to the browser before submission.
 */

export const QUIZ_LENGTH = 10;

export type QuizQuestion = {
  /** word location "s:a:w" */
  location: string;
  surah: number;
  ayah: number;
  wordIndex: number; // 1-based position in the verse
  word: string;
  /** verse words as displayed (Tanzil spelling where aligned), for showing the word in context */
  verseWords: string[];
  options: string[]; // four roots, shuffled
};
export type Quiz = { surah: number; seed: number; questions: QuizQuestion[]; answers: string[] };

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function buildRootQuiz(surah: number, seed: number): Promise<Quiz | null> {
  const verses = await getVerses(surah);
  if (!verses.length) return null;
  const rand = rng(seed * 1000 + surah);

  // One candidate word per distinct root, so no root is asked twice.
  const byRoot = new Map<string, { v: number; w: number }[]>();
  verses.forEach((verse, v) =>
    verse.words.forEach((word, w) => {
      if (!word.root) return;
      if (!byRoot.has(word.root)) byRoot.set(word.root, []);
      byRoot.get(word.root)!.push({ v, w });
    }),
  );
  const surahRoots = [...byRoot.keys()];
  if (!surahRoots.length) return null;
  // Distractors come from the same surah when it has enough roots, else from the whole corpus.
  const pool = surahRoots.length >= 8 ? surahRoots : Object.keys(await getRootIndex());

  const chosen = shuffle(surahRoots, rand).slice(0, QUIZ_LENGTH);
  const questions: QuizQuestion[] = [];
  const answers: string[] = [];
  for (const root of chosen) {
    const places = byRoot.get(root)!;
    const { v, w } = places[Math.floor(rand() * places.length)];
    const verse = verses[v];
    const distractors = shuffle(pool.filter((r) => r !== root), rand).slice(0, 3);
    questions.push({
      location: verse.words[w].location,
      surah,
      ayah: verse.ayah,
      wordIndex: w + 1,
      word: verse.tanzilWords?.[w] ?? verse.words[w].text,
      verseWords: verse.words.map((x, i) => verse.tanzilWords?.[i] ?? x.text),
      options: shuffle([root, ...distractors], rand),
    });
    answers.push(root);
  }
  return { surah, seed, questions, answers };
}

export function scoreQuiz(quiz: Quiz, given: (string | null)[]) {
  const results = quiz.questions.map((q, i) => ({
    location: q.location,
    given: given[i] ?? null,
    correct: quiz.answers[i],
    ok: given[i] === quiz.answers[i],
  }));
  return { score: results.filter((r) => r.ok).length, total: results.length, results };
}
