import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { categories, claims, sources } from "@/content/evidence";
import { ui } from "@/content/ui";
import { world1 } from "@/content/world1";
import { worlds } from "@/content/worlds";
import { stages } from "@/engine/journey";
import { slots } from "@/engine/media";
import { mergeLive, mergeWorlds, noLive } from "@/game/live";
import { applyOverrides, fill, flatten } from "@/lib/l10n";
import { safeNext } from "@/lib/safe-next";

const all = { ...flatten(ui, "ui"), ...flatten(world1, "w1"), ...flatten(worlds, "worlds"), ...flatten(claims, "claims"), ...flatten(categories, "cat"), ...flatten(slots, "slots") };
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("both languages", () => {
  it.each(Object.entries(all))("%s", (key, l) => {
    if (/^w1\.vow\.templates\.4\./.test(key) && !l.en && !l.ar) return; // the blank "your own" template
    expect(l.en.trim()).not.toBe("");
    expect(l.ar).toMatch(/[\u0600-\u06ff]/);
    expect(l.en).not.toMatch(/[\u0600-\u06ff]/);
    expect(holes(l.ar)).toEqual(holes(l.en));
  });
});

describe("evidence", () => {
  const ids = new Set(sources.map((s) => s.id));
  it("has unique ids, and no source sits unused", () => {
    expect(ids.size).toBe(sources.length);
    expect(new Set(claims.map((c) => c.id)).size).toBe(claims.length);
    expect(sources.filter((s) => !claims.some((c) => c.sources.includes(s.id)))).toEqual([]);
  });
  it.each(claims.map((c) => [c.id, c] as const))("%s is sourced, limited and honestly graded", (_, c) => {
    expect(c.sources.length).toBeGreaterThan(0);
    for (const s of c.sources) expect(ids.has(s)).toBe(true);
    expect(c.limits.en.length).toBeGreaterThan(40);
    const kinds = c.sources.map((s) => sources.find((x) => x.id === s)!.kind);
    if (c.category === "A" || c.category === "B") expect(kinds.some((k) => ["empirical", "meta-analysis", "review"].includes(k))).toBe(true);
    expect(`${c.statement.en} ${c.summary.en}`).not.toMatch(/science proves|scientifically proven|studies prove/i);
  });
  it.each(sources.map((s) => [s.id, s] as const))("source %s is traceable", (_, s) => {
    expect(s.url).toMatch(/^https:\/\//);
    if (s.doi) expect(s.url).toBe(`https://doi.org/${s.doi}`);
    expect(s.checked.on).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  it("backs every stage of World 1", () => {
    for (const s of stages) expect(claims.some((c) => c.world === 1 && c.stage === s)).toBe(true);
  });
});

describe("the gate", () => {
  it("has exactly one supported answer per riddle, and a reason for every answer", () => {
    for (const q of world1.gate.quiz) {
      expect(q.options.filter((o) => o.right)).toHaveLength(1);
      for (const o of q.options) expect(o.why.en.length).toBeGreaterThan(15);
    }
  });
  it("gives every dilemma response both a benefit and a cost", () => {
    for (const d of world1.gate.dilemmas) for (const o of d.options) expect(o.opens.en && o.costs.en).toBeTruthy();
  });
});

describe("worlds", () => {
  it("only World 1 claims to be open, because only World 1 is built", () => {
    expect(worlds.map((w) => w.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(worlds.filter((w) => w.status === "open").map((w) => w.n)).toEqual([1]);
  });
  const row = (n: number, published: boolean) => ({ n, published, title: { en: "T", ar: "" }, question: { en: "", ar: "" }, experience: { en: "", ar: "" } });
  it("publishing in the database cannot open an unbuilt world; unpublishing closes a built one", () => {
    expect(mergeWorlds([row(5, true)]).find((w) => w.n === 5)?.status).toBe("building");
    expect(mergeWorlds([row(1, false)])[0].status).toBe("building");
    expect(mergeWorlds([row(1, true)])[0]).toMatchObject({ status: "open", title: { en: "T", ar: "الإنسان النائم" } });
    expect(mergeWorlds([row(13, true)])).toHaveLength(13);
  });
  it("a retired claim disappears", () => {
    expect(mergeLive({ ...noLive, retired: ["if-then"] }).claims.some((c) => c.id === "if-then")).toBe(false);
  });
});

describe("text tools", () => {
  it("applies published edits without blanking the other language", () => {
    const o = applyOverrides(world1, "w1", { "w1.title": { en: "New", ar: " " }, "w1.intro.0.text": { ar: "جديد" } });
    expect(o.title).toEqual({ en: "New", ar: world1.title.ar });
    expect(o.intro[0].text).toEqual({ en: world1.intro[0].text.en, ar: "جديد" });
    expect(Array.isArray(o.intro)).toBe(true);
    expect(o.gate.quiz[0].options.filter((x) => x.right)).toHaveLength(1);
  });
  it("writes numbers in the reader's numerals", () => {
    expect(fill("{n} of {m} {x}", { n: 3, m: 12 }, "en")).toBe("3 of 12 {x}");
    expect(fill("{n}", { n: 12 }, "ar")).toBe("١٢");
  });
});

it("follows only this app's own links after sign-in", () => {
  expect(safeNext("/ar/journal")).toBe("/ar/journal");
  expect(safeNext("/en/auth?mode=new")).toBe("/en/auth?mode=new");
  for (const bad of ["//evil.test", "https://evil.test", "/fr/x", "/en/../..", "/en\\evil", null]) expect(safeNext(bad)).toBe("/en/journal");
});

it("ships no service-role key usage", () => {
  for (const f of ["src/lib/supabase/env.ts", "src/lib/supabase/server.ts", "src/lib/live-data.ts", ".env.example"]) expect(readFileSync(f, "utf8")).not.toMatch(/SERVICE_ROLE|service_role/);
});
