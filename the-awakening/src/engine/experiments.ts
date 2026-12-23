import { coin, shuffle, type Rng } from "./rng";

/* ---------- The Registry: default effect ---------- */
export type Bit = 0 | 1;
export const tossDefaults = (n: number, r: Rng): Bit[] => Array.from({ length: n }, () => (coin(r) ? 1 : 0));
export function analyseDefaults(defaults: Bit[], chosen: Bit[]) {
  const total = defaults.length;
  const kept = defaults.filter((d, i) => chosen[i] === d).length;
  return { total, kept, odds: 2 ** total, level: kept === total ? "all" : kept >= total / 2 ? "most" : "few" } as const;
}

/* ---------- The House of Banners: choice blindness ---------- */
export type BannerTrial = { pair: number; picked: Bit; shown: Bit; swapped: boolean };
/** Three of the chosen banners come back; the middle one is switched for the banner that was rejected. */
export function planBanners(picks: Bit[], r: Rng): BannerTrial[] {
  const pairs = shuffle(picks.map((_, i) => i), r).slice(0, 3);
  return pairs.map((pair, i) => {
    const swapped = i === 1;
    const picked = picks[pair];
    return { pair, picked, swapped, shown: swapped ? ((1 - picked) as Bit) : picked };
  });
}

/* ---------- The Crossing: an over-practised rule is reversed ---------- */
export type Signal = "sun" | "moon";
export type Side = "left" | "right";
export type Step = { signal: Signal; reversed: boolean };
export type StepResult = Step & { answer: Side | null; ms: number };
export const LEARN = 20;
export const AFTER = 12;
export const DEADLINE_MS = 1100;

export const correctSide = ({ signal, reversed }: Step): Side => ((signal === "sun") !== reversed ? "left" : "right");

/** Balanced signals, never more than three alike in a row. */
export function planCrossing(r: Rng): Step[] {
  const block = (n: number, reversed: boolean): Step[] => {
    for (;;) {
      const s = shuffle(Array.from({ length: n }, (_, i): Signal => (i % 2 ? "moon" : "sun")), r);
      if (!s.some((v, i) => i >= 3 && v === s[i - 1] && v === s[i - 2] && v === s[i - 3]))
        return s.map((signal) => ({ signal, reversed }));
    }
  };
  return [...block(LEARN, false), ...block(AFTER, true)];
}

const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function analyseCrossing(results: StepResult[]) {
  const wrong = (x: StepResult) => x.answer !== null && x.answer !== correctSide(x);
  const right = (x: StepResult) => x.answer !== null && !wrong(x);
  // The first steps are for learning the rule; they are not counted.
  const before = results.filter((x) => !x.reversed).slice(6);
  const after = results.filter((x) => x.reversed);
  const msBefore = Math.round(median(before.filter(right).map((x) => x.ms)));
  const msAfter = Math.round(median(after.filter(right).map((x) => x.ms)));
  const slips = after.filter(wrong).length;
  const errors = before.filter(wrong).length;
  const slower = msBefore && msAfter ? msAfter - msBefore : 0;
  // Compared as rates, because the two blocks differ in length.
  const slippedMore = slips / after.length - errors / Math.max(1, before.length) >= 0.1;
  return { n: after.length, m: before.length, slips, errors, msBefore, msAfter, slower, showsHabit: slippedMore || slower >= 40 };
}

/* ---------- The Square of Windows: social influence ---------- */
export type SquareRound = { truth: number; direction: 1 | -1 };
export type SquareAnswer = SquareRound & { first: number; crowd: number; final: number };
export const planSquare = (r: Rng): SquareRound[] =>
  [38, 64, 91].map((base) => ({ truth: base + Math.floor(r() * 15) - 7, direction: coin(r) ? 1 : -1 }));
/** "The crowd" is the player's own number moved 40% by a coin toss (never less than 3 away). */
export const crowdNumber = (first: number, direction: 1 | -1) =>
  Math.max(1, direction === 1 ? first + Math.max(3, Math.round(first * 0.4)) : first - Math.max(3, Math.round(first * 0.4)));

export function analyseSquare(answers: SquareAnswer[]) {
  const shifts = answers
    .filter((a) => a.crowd !== a.first)
    .map((a) => Math.min(1, Math.max(0, (a.final - a.first) / (a.crowd - a.first))));
  const shift = shifts.length ? shifts.reduce((s, x) => s + x, 0) / shifts.length : 0;
  const err = (k: "first" | "final") => answers.reduce((s, a) => s + Math.abs(a[k] - a.truth) / a.truth, 0) / answers.length;
  const diff = err("first") - err("final");
  return { pct: Math.round(shift * 100), outcome: diff > 0.03 ? "helped" : diff < -0.03 ? "hurt" : "same" } as const;
}

/* ---------- The Archive ---------- */
export type BeliefAnswer = { id: string; text?: string; origin?: string; elsewhere?: string; verdict?: string };
export function analyseBeliefs(b: BeliefAnswer[]) {
  return {
    n: b.length,
    inherited: b.filter((x) => x.origin && x.origin !== "life" && x.origin !== "unknown").length,
    kept: b.filter((x) => x.verdict === "keep" || x.verdict === "refine").length,
  };
}
