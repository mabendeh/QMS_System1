import { describe, expect, it } from "vitest";
import { collocates, distribution, findHits, getTokens, kwic, parseQuery } from "@/lib/quran/concordance";
import { getRootIndex } from "@/lib/quran/data";

describe("concordance", () => {
  it("indexes every word of the Quran once", async () => {
    const { tokens } = await getTokens();
    expect(tokens.length).toBe(77429);
  });

  it("a root search finds exactly the corpus occurrences of the root", async () => {
    const idx = await getRootIndex();
    for (const r of ["صبر", "كتب", "نفس"]) expect((await findHits({ q: r, by: "root" })).length).toBe(idx[r].locs.length);
    expect((await findHits({ q: "ص ب ر", by: "root" })).length).toBe(idx["صبر"].locs.length);
  });

  it("lemma search separates الرحمن from الرحيم", async () => {
    expect((await findHits({ q: "رَحْمٰن", by: "lemma" })).length).toBe(57);
    expect((await findHits({ q: "رَحِيم", by: "lemma" })).length).toBe(116);
  });

  it("phrase search finds a phrase in order inside one verse, and KWIC keeps to the verse", async () => {
    const hits = await findHits({ q: "حقا علينا", by: "phrase" });
    expect(hits.map((h) => `${h.s}:${h.a}`)).toEqual(["10:103", "30:47"]);
    const [line] = await kwic(hits.slice(1), 4);
    expect(line.match.length).toBe(2);
    expect(line.right.length).toBeLessThanOrEqual(4);
  });

  it("word search with a wildcard, filters by revelation and surah range", async () => {
    const all = await findHits({ q: "*صبر*", by: "word" });
    const mec = await findHits({ q: "*صبر*", by: "word", rev: "meccan" });
    expect(all.length).toBeGreaterThan(mec.length);
    const inRange = await findHits({ q: "صبر", by: "root", from: 2, to: 3 });
    expect(inRange.every((h) => h.s >= 2 && h.s <= 3)).toBe(true);
  });

  it("distribution adds up and collocates are scored against the whole corpus", async () => {
    const hits = await findHits({ q: "صبر", by: "root" });
    const d = await distribution(hits);
    expect(d.meccan + d.medinan).toBe(hits.length);
    expect(d.bySurah.reduce((a, b) => a + b.n, 0)).toBe(hits.length);
    const c = await collocates(hits, 3);
    expect(c.length).toBeGreaterThan(3);
    for (const x of c) {
      expect(x.observed).toBe(x.left + x.right);
      expect(x.observed).toBeGreaterThan(x.expected);
    }
    for (let i = 1; i < c.length; i++) expect(c[i - 1].ll).toBeGreaterThanOrEqual(c[i].ll);
  });

  it("parses requests safely", () => {
    expect(parseQuery({})).toBeNull();
    expect(parseQuery({ q: "حقا علينا" })?.by).toBe("phrase");
    expect(parseQuery({ q: "صبر", by: "root", from: "999", pos: "<script>" })).toMatchObject({ by: "root", from: undefined, pos: undefined });
  });
});
