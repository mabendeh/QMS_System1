import { describe, expect, it } from "vitest";
import { canEnter, isCurrent, type Membership } from "@/engine/access";
import {
  AFTER, analyseBeliefs, analyseCrossing, analyseDefaults, analyseSquare, correctSide, crowdNumber, LEARN, planBanners,
  planCrossing, planSquare, tossDefaults, type Bit, type StepResult,
} from "@/engine/experiments";
import { dawn, discoveries, emptyJourney, isOpen, mergeEntries, mergeProgress, parseJourney, progressSchema, stages, type Entry } from "@/engine/journey";
import { embedUrl, pickMedia, type Media } from "@/engine/media";
import { rng } from "@/engine/rng";

const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

describe("the registry", () => {
  it("fills the form by fair coin tosses", () => {
    const all = seeds.flatMap((s) => tossDefaults(4, rng(s)));
    const share = all.filter(Boolean).length / all.length;
    expect(share).toBeGreaterThan(0.43);
    expect(share).toBeLessThan(0.57);
  });
  it("counts what was left alone and states the real odds", () => {
    expect(analyseDefaults([0, 1, 1, 0], [0, 1, 1, 0])).toEqual({ total: 4, kept: 4, odds: 16, level: "all" });
    expect(analyseDefaults([0, 1, 1, 0], [1, 1, 1, 1]).level).toBe("most");
    expect(analyseDefaults([0, 0, 0, 0], [1, 1, 1, 0]).level).toBe("few");
  });
});

describe("the banners", () => {
  it("shows three different chosen banners and switches exactly one for the rejected one", () => {
    for (const s of seeds) {
      const picks: Bit[] = [0, 1, 1, 0, 1];
      const t = planBanners(picks, rng(s));
      expect(new Set(t.map((x) => x.pair)).size).toBe(3);
      expect(t.filter((x) => x.swapped)).toHaveLength(1);
      for (const x of t) {
        expect(x.picked).toBe(picks[x.pair]);
        expect(x.shown === x.picked).toBe(!x.swapped);
      }
    }
  });
});

describe("the crossing", () => {
  const run = (f: (i: number, reversed: boolean) => { ok: boolean; ms: number }): StepResult[] =>
    planCrossing(rng(3)).map((s, i) => {
      const { ok, ms } = f(i, s.reversed);
      const right = correctSide(s);
      return { ...s, answer: ok ? right : right === "left" ? "right" : "left", ms };
    });
  it("balances the signals and never shows four alike in a row", () => {
    for (const s of seeds) {
      const p = planCrossing(rng(s));
      expect(p).toHaveLength(LEARN + AFTER);
      expect(p.filter((x) => !x.reversed && x.signal === "sun")).toHaveLength(LEARN / 2);
      for (const half of [p.slice(0, LEARN), p.slice(LEARN)]) expect(half.map((x) => x.signal[0]).join("")).not.toMatch(/ssss|mmmm/);
    }
  });
  it("reverses the rule", () => {
    expect(correctSide({ signal: "sun", reversed: false })).toBe("left");
    expect(correctSide({ signal: "sun", reversed: true })).toBe("right");
    expect(correctSide({ signal: "moon", reversed: true })).toBe("left");
  });
  it("reports an effect only when the player's own data show one", () => {
    expect(analyseCrossing(run(() => ({ ok: true, ms: 420 }))).showsHabit).toBe(false);
    expect(analyseCrossing(run((_, rev) => ({ ok: true, ms: rev ? 520 : 400 })))).toMatchObject({ slower: 120, slips: 0, showsHabit: true });
    expect(analyseCrossing(run((i, rev) => ({ ok: !rev || i % 3 > 0, ms: 400 }))).showsHabit).toBe(true);
  });
  it("does not mistake steady error for a slip, and survives no answers at all", () => {
    expect(analyseCrossing(run((i) => ({ ok: i % 4 > 0, ms: 400 }))).showsHabit).toBe(false);
    expect(analyseCrossing(planCrossing(rng(1)).map((s) => ({ ...s, answer: null, ms: 1100 })))).toMatchObject({ slips: 0, slower: 0, showsHabit: false });
  });
});

describe("the square", () => {
  it("invents the crowd's number from the player's own", () => {
    expect(crowdNumber(50, 1)).toBe(70);
    expect(crowdNumber(50, -1)).toBe(30);
    expect(crowdNumber(0, -1)).toBe(1);
    expect(planSquare(rng(5)).every((r) => r.truth >= 31 && r.truth <= 98)).toBe(true);
  });
  it("measures movement toward the crowd and whether it helped", () => {
    const a = (truth: number, first: number, crowd: number, final: number) => ({ truth, first, crowd, final, direction: 1 as const });
    expect(analyseSquare([a(70, 50, 70, 60)])).toEqual({ pct: 50, outcome: "helped" });
    expect(analyseSquare([a(50, 50, 70, 70)])).toEqual({ pct: 100, outcome: "hurt" });
    expect(analyseSquare([a(50, 50, 70, 50)])).toEqual({ pct: 0, outcome: "same" });
    expect(analyseSquare([a(50, 50, 70, 30)]).pct).toBe(0); // moving away is not negative conformity
  });
});

it("the archive counts, and does not judge", () => {
  expect(analyseBeliefs([{ id: "a", origin: "family", verdict: "keep" }, { id: "b", origin: "life", verdict: "down" }, { id: "c" }])).toEqual({ n: 3, inherited: 1, kept: 1 });
});

describe("the journey", () => {
  const p = (x: object) => progressSchema.parse(x);
  it("opens places in order", () => {
    expect(isOpen("registry", p({}))).toBe(false);
    const started = { arrival: { defaults: [0, 0, 0, 0], chosen: [0, 0, 0, 0] } };
    expect(isOpen("crossing", p(started))).toBe(true);
    expect(isOpen("archive", p({ ...started, done: ["registry", "banners", "crossing"] }))).toBe(false);
    expect(isOpen("archive", p({ ...started, done: ["registry", "banners", "crossing", "square"] }))).toBe(true);
    expect(isOpen("vow", p({ done: ["archive"] }))).toBe(false);
  });
  it("raises the dawn step by step, fully only at the end", () => {
    let last = -1;
    for (let i = 0; i <= stages.length; i++) {
      const d = dawn(p({ done: stages.slice(0, i) }));
      expect(d).toBeGreaterThan(last);
      expect(d).toBeLessThan(1);
      last = d;
    }
    expect(dawn(p({ finishedAt: "x" }))).toBe(1);
  });
  it("merges two devices without losing progress, in either order", () => {
    const a = p({ done: ["banners"], guessBefore: 30, updatedAt: "2026-01-01", fragments: ["window"], backup: { on: true, at: "2026-01-01" } });
    const b = p({ done: ["registry"], guessBefore: 70, updatedAt: "2026-01-02", finishedAt: "2026-01-02", backup: { on: false, at: "2026-01-03" } });
    const m = mergeProgress(a, b);
    expect(m).toEqual(mergeProgress(b, a));
    expect(m).toMatchObject({ done: ["registry", "banners"], guessBefore: 70, fragments: ["window"], finishedAt: "2026-01-02" });
    expect(mergeProgress(m, m)).toEqual(m);
  });
  it("lets the latest consent decision win, even against newer progress", () => {
    const off = p({ updatedAt: "2026-01-01", backup: { on: false, at: "2026-01-05" } });
    const stale = p({ updatedAt: "2026-02-01", backup: { on: true, at: "2026-01-01" } });
    expect(mergeProgress(stale, off).backup.on).toBe(false);
  });
  it("keeps the newest writing and carries deletions across", () => {
    const e = (updatedAt: string, deleted?: boolean): Entry => ({ id: "x", kind: "reflection", body: deleted ? null : { text: updatedAt }, updatedAt, deleted });
    expect(mergeEntries({ x: e("1") }, { x: e("2", true) }).x.deleted).toBe(true);
    expect(mergeEntries({ x: e("3") }, { x: e("2", true) }).x.deleted).toBeUndefined();
  });
  it("starts fresh from damaged storage", () => {
    for (const bad of [null, "", "{", "[]", '{"v":2}', '{"v":1,"progress":{"done":["nowhere"]},"entries":{}}']) expect(parseJourney(bad)).toEqual(emptyJourney());
  });
  it("rewards curiosity, never how much someone discloses", () => {
    const j = emptyJourney();
    for (let i = 0; i < 9; i++) j.entries[i] = { id: `${i}`, kind: "reflection", body: { text: "long and personal" }, updatedAt: "1" };
    expect(discoveries(j)).toEqual([]);
    j.progress.limitsRead = ["a", "b", "c", "d", "e"];
    expect(discoveries(j)).toEqual(["read-limits", "sceptic"]);
  });
});

describe("access", () => {
  const now = new Date("2026-06-15");
  const m = (x: Partial<Membership>): Membership => ({ plan: "traveller", status: "active", periodEnd: null, ...x });
  it("never opens an unbuilt world, and never closes the free one", () => {
    expect(canEnter({ free: false, status: "building" }, [m({})], now)).toBe("building");
    expect(canEnter({ free: true, status: "open" }, [], now)).toBe("yes");
  });
  it("needs a plan that covers the journey", () => {
    const w = { free: false, status: "open" as const };
    expect(canEnter(w, [], now)).toBe("plan");
    expect(canEnter(w, [m({ plan: "research" })], now)).toBe("plan");
    expect(canEnter(w, [m({ plan: "family" })], now)).toBe("yes");
  });
  it("honours paid time after cancelling and a week's grace after a failed payment", () => {
    expect(isCurrent(m({ status: "canceled", periodEnd: "2026-06-20" }), now)).toBe(true);
    expect(isCurrent(m({ status: "canceled" }), now)).toBe(false);
    expect(isCurrent(m({ status: "past_due", periodEnd: "2026-06-10" }), now)).toBe(true);
    expect(isCurrent(m({ status: "past_due", periodEnd: "2026-06-01" }), now)).toBe(false);
  });
});

describe("media", () => {
  const m = (x: Partial<Media>): Media => ({ id: "a1", slot: "w1-intro", provider: "youtube", ref: "dQw4w9WgXcQ", origin: "original", objective_en: "x".repeat(10), objective_ar: "x".repeat(10), status: "ready", ...x });
  it("refuses anything that is not a plain, known embed", () => {
    expect(embedUrl(m({}))).toContain("youtube-nocookie.com");
    expect(embedUrl(m({ ref: "x?autoplay=1" }))).toBeNull();
    expect(embedUrl(m({ provider: "file", ref: "javascript:alert(1)" }))).toBeNull();
    expect(embedUrl(m({ provider: "file", ref: "http://a.test/v.mp4" }))).toBeNull();
    expect(embedUrl(m({ provider: "file", ref: "/media/../secret" }))).toBeNull();
    expect(embedUrl(m({ provider: "file", ref: "/media/intro.mp4" }))).toBe("/media/intro.mp4");
  });
  it("never offers a draft, and prefers the player's language", () => {
    expect(pickMedia("w1-intro", [m({ status: "draft" })], "en")).toBeNull();
    expect(pickMedia("w1-intro", [m({ id: "en" }), m({ id: "ar", captions_ar: "/media/ar.vtt" })], "ar")?.id).toBe("ar");
  });
});
