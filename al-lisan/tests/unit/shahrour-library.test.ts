import { describe, expect, it } from "vitest";
import { CATEGORIES, CONCEPTS, conceptsFor, LIMIT_EXAMPLES, LIMIT_TYPES, limitExampleFor, NO_VERIFIED_SOURCE, WORKS } from "@/lib/shahrour/library";
import { getSurahs, getVerses } from "@/lib/quran/data";
import { normalizeArabic } from "@/lib/quran/arabic";

describe("Shahrour research library", () => {
  it("every verse it cites exists; a concept matched by a term cites at least one verse containing it", async () => {
    const counts = (await getSurahs()).map((s) => s.verses);
    for (const c of CONCEPTS) {
      let withTerm = 0;
      for (const ref of c.verses) {
        const [s, a] = ref.split(":").map(Number);
        expect(a <= counts[s - 1], `${c.id} ${ref}`).toBe(true);
        const v = (await getVerses(s))[a - 1];
        const m = c.match;
        if (m && v.words.some((w) => w.root === m.root && (!m.lemmas || m.lemmas.some((l) => normalizeArabic(l) === normalizeArabic(w.lemma ?? ""))))) withTerm++;
      }
      if (c.match && c.verses.length) expect(withTerm, c.id).toBeGreaterThan(0);
    }
    for (const e of LIMIT_EXAMPLES) for (const ref of e.verses) expect(Number(ref.split(":")[1]) <= counts[Number(ref.split(":")[0]) - 1], ref).toBe(true);
  });

  it("is internally consistent and makes no claim of quotation", () => {
    const works = new Set(WORKS.map((w) => w.id));
    for (const c of CONCEPTS) {
      expect(CATEGORIES).toContain(c.category);
      for (const w of c.works) expect(works.has(w), `${c.id} -> ${w}`).toBe(true);
      // Summaries are paraphrase: no quotation marks around Arabic or English wording attributed to him.
      for (const s of [c.shahrour.ar, c.shahrour.en]) expect(/[«»“”]/.test(s), c.id).toBe(false);
      for (const f of [c.shahrour, c.mainstream, c.critique, c.open]) expect(f.ar.trim() && f.en.trim(), c.id).toBeTruthy();
    }
    expect(new Set(LIMIT_EXAMPLES.map((e) => e.type))).toEqual(new Set(LIMIT_TYPES));
    expect(NO_VERIFIED_SOURCE.ar).toContain("ليس اقتباساً أو موقفاً منسوباً إليه");
  });

  it("matches concepts to a verse by its words and by the cited examples", async () => {
    const words = async (s: number, a: number) => (await getVerses(s))[a - 1].words.map((w) => ({ root: w.root ?? null, lemma: w.lemma ?? null }));
    expect(conceptsFor(await words(2, 2), ["2:2"]).map((c) => c.id)).toContain("kitab");
    expect(conceptsFor(await words(15, 87), ["15:87"]).map((c) => c.id)).toEqual(expect.arrayContaining(["quran", "sab-mathani"]));
    expect(conceptsFor(await words(3, 7), ["3:7"]).map((c) => c.id)).toEqual(expect.arrayContaining(["kitab", "umm-al-kitab", "muhkam-mutashabih"]));
    expect(conceptsFor(await words(4, 11), ["4:11"]).map((c) => c.id)).toContain("limits");
    expect(limitExampleFor(["24:2"])?.type).toBe("single_point");
    expect(limitExampleFor(["112:1"])).toBeNull();
    expect(conceptsFor(await words(112, 1), ["112:1"])).toEqual([]);
  });
});

describe("Shahrour tab on a verse", () => {
  it("shows the related concepts, labelled, and the disclosure when no verified passage exists", async () => {
    const { getShahrourReading } = await import("@/lib/shahrour/reading");
    const r = (await getShahrourReading(33, 40))!;
    expect(r.passages).toEqual([]);
    expect(r.concepts.map((c) => c.id)).toContain("nubuwwa-risala");
    expect(r.noSource.ar).toContain("لا يتوفر لدينا نص موثق");
    expect(r.noSource.ar).toContain("ليس اقتباساً");
    expect(await getShahrourReading(1, 99)).toBeNull();
  });
});
