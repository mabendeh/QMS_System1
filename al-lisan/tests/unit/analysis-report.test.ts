import { describe, expect, it } from "vitest";
import {
  buildReportTurn,
  hasLensMarker,
  normalizeParams,
  parseRawReport,
  referencesIn,
  reportKey,
  reportToMarkdown,
  REPORT_SYSTEM,
  scopeKind,
  validateReport,
  type AnalysisParams,
  type RawReport,
} from "@/lib/analysis/report";
import { buildAnalysisInput, getVerseCounts } from "@/lib/analysis/report-input";

const base: AnalysisParams = { surah: 96, from: 1, to: 1, window: 3, depth: "deep", lenses: true, strict: true, locale: "ar" };

const raw = (over: Partial<RawReport> = {}): RawReport => ({
  L1: { items: [{ label: "السياق", text: "أول آية في السورة.", evidence: ["verse:96:1"] }], occasion: { status: "none_known", text: "لا يُعرف سبب خاص." } },
  L2: [{ label: "ٱقْرَأْ", text: "فعل أمر من الجذر ق ر أ.", evidence: ["morph:96:1"] }],
  L3: [{ label: "بِ", text: "حرف جر.", evidence: ["particles"] }],
  L4: [],
  L5: [{ lens: "psychological", confidence: "contemporary_reading", text: "قراءة نفسية معاصرة.", evidence: [] }],
  L6: { disagreement: false, crux: "", positions: [] },
  L7: { meaning: [{ text: "الأمر بالقراءة.", from: ["L2.1"] }], benefits: [{ kind: "educational", text: "التعلّم.", from: ["L5.1"] }], open: [] },
  ...over,
});

describe("analysis request", () => {
  it("normalizes parameters and rejects ranges that do not exist", async () => {
    const counts = await getVerseCounts();
    expect(normalizeParams({ surah: "96", from: "1" }, counts)).toEqual({ ...base });
    expect(normalizeParams({ surah: "2", from: "255", to: "257", window: "9", depth: "research", lenses: "0", strict: "0", locale: "en" }, counts)).toEqual({
      surah: 2, from: 255, to: 257, window: 5, depth: "research", lenses: false, strict: false, locale: "en",
    });
    expect(normalizeParams({ surah: "96", from: "20" }, counts)).toBeNull();
    expect(normalizeParams({ surah: "115", from: "1" }, counts)).toBeNull();
    expect(normalizeParams({ surah: "2", from: "5", to: "3" }, counts)).toBeNull();
    expect(normalizeParams({ surah: "abc" }, counts)).toBeNull();
  });

  it("names the scope and gives each request its own cache key", () => {
    expect(scopeKind({ from: 1, to: 1 }, 19)).toBe("verse");
    expect(scopeKind({ from: 1, to: 5 }, 19)).toBe("passage");
    expect(scopeKind({ from: 1, to: 19 }, 19)).toBe("surah");
    expect(reportKey(base)).toBe("96:1-1|w3|deep|c1|s1|ar");
    expect(reportKey({ ...base, lenses: false })).not.toBe(reportKey(base));
  });
});

describe("computed facts", () => {
  it("a single verse: text, context window, word table, roots, particles, cross-references", async () => {
    const out = (await buildAnalysisInput(base))!;
    const f = out.facts;
    expect(f.kind).toBe("verse");
    expect(f.verses.map((v) => v.key)).toEqual(["96:1"]);
    expect(f.before).toEqual([]);
    expect(f.after.map((v) => v.key)).toEqual(["96:2", "96:3", "96:4"]);
    expect(f.detail).toBe(true);
    expect(f.words.find((w) => w.position === 1)?.root).toBe("قرأ");
    expect(f.roots.map((r) => r.root)).toContain("قرأ");
    expect(f.roots.find((r) => r.root === "قرأ")?.inQuran).toBe(88);
    expect(f.particles.length).toBeGreaterThan(0);
    expect(f.crossRefs.length).toBeGreaterThan(0);
    expect(f.crossRefs.length).toBeLessThanOrEqual(12);
    const ids = out.docs.map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining(["verse:96:1", "morph:96:1", "root:قرأ", "particles", "verse:96:2"]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every cross-reference candidate really shares the listed roots, at the listed word", async () => {
    const { getVerses } = await import("@/lib/quran/data");
    const { facts } = (await buildAnalysisInput({ ...base, surah: 2, from: 255, to: 255, depth: "research" }))!;
    expect(facts.crossRefs.length).toBeGreaterThan(5);
    for (const c of facts.crossRefs) {
      expect(c.key).not.toBe("2:255");
      const target = (await getVerses(c.surah))[c.ayah - 1];
      expect(target.text).toBe(c.text);
      for (const r of c.sharedRoots) expect(target.words[c.positions[r] - 1].root).toBe(r);
    }
  });

  it("a whole surah: no word table for a long one, the range never cites itself", async () => {
    const short = (await buildAnalysisInput({ ...base, surah: 112, from: 1, to: 4 }))!.facts;
    expect(short.kind).toBe("surah");
    expect(short.detail).toBe(true);
    const long = (await buildAnalysisInput({ ...base, surah: 2, from: 1, to: 286 }))!;
    expect(long.facts.kind).toBe("surah");
    expect(long.facts.detail).toBe(false);
    expect(long.facts.words).toEqual([]);
    expect(long.facts.verses).toHaveLength(286);
    expect(long.facts.crossRefs.every((c) => c.surah !== 2)).toBe(true);
    expect(long.docs.some((d) => d.id.startsWith("morph:"))).toBe(false);
  });

  it("edge cases: a refrain verse is flagged; a one-word verse still works", async () => {
    const refrain = (await buildAnalysisInput({ ...base, surah: 55, from: 13, to: 13 }))!;
    expect(refrain.facts.refrains).toEqual([{ key: "55:13", count: 31 }]);
    expect(refrain.docs.map((d) => d.id)).toContain("patterns:55:13");
    const tiny = (await buildAnalysisInput({ ...base, surah: 55, from: 1, to: 1 }))!.facts;
    expect(tiny.words).toHaveLength(1);
    expect(tiny.before).toEqual([]);
  });
});

describe("checks on the model's reply", () => {
  const ctx = async (over = {}) => {
    const input = (await buildAnalysisInput(base))!;
    return {
      input,
      c: { docIds: new Set(input.docs.map((d) => d.id)), crossRefs: input.facts.crossRefs, verseCounts: await getVerseCounts(), lenses: true, strict: true, ...over },
    };
  };

  it("keeps a clean report, gives items stable ids and marks verified evidence", async () => {
    const { c } = await ctx();
    const r = validateReport(raw(), c);
    expect(r.L2[0]).toMatchObject({ id: "L2.1", evidence: [{ id: "morph:96:1", ok: true }] });
    expect(r.L5?.[0].id).toBe("L5.1");
    expect(r.L7.meaning[0].from).toEqual(["L2.1"]);
    expect(Object.values(r.removed).every((n) => n === 0)).toBe(true);
  });

  it("1. references: drops cross-references that are not candidates or do not share the stated root", async () => {
    const { input, c } = await ctx();
    const good = input.facts.crossRefs[0];
    const r = validateReport(
      raw({
        L4: [
          { ref: good.key, relation: "clarifies", shared: [...good.sharedRoots[0]].join(" "), text: "توضيح." },
          { ref: "2:255", relation: "contrasts", shared: "قرأ", text: "ليست مرشحة." },
          { ref: good.key, relation: "develops", shared: good.sharedRoots[0], text: "مكررة." },
          { ref: input.facts.crossRefs[1].key, relation: "develops", shared: "زلزل", text: "جذر غير مشترك." },
        ],
      }),
      c,
    );
    expect(r.L4).toHaveLength(1);
    expect(r.L4[0]).toMatchObject({ id: "L4.1", ref: good.key, shared: good.sharedRoots[0], position: good.positions[good.sharedRoots[0]] });
    expect(r.removed.badCrossRef).toBe(3);
  });

  it("1. references: drops any item that mentions a verse that does not exist", async () => {
    const { c } = await ctx();
    const r = validateReport(
      raw({ L2: [{ text: "انظر 2:300 مثلاً.", evidence: ["morph:96:1"] }, { text: "انظر 2:255.", evidence: ["morph:96:1"] }], L7: { meaning: [{ text: "كما في 115:1.", from: ["L2.2"] }], benefits: [], open: ["راجع 96:99"] } }),
      c,
    );
    expect(r.L2.map((i) => i.id)).toEqual(["L2.2"]);
    expect(r.L7.meaning).toEqual([]);
    expect(r.L7.open).toEqual([]);
    expect(r.removed.badReference).toBe(2);
    expect(referencesIn("بين 2:255 و 96:1-5 والساعة 10:30:00")).toEqual(["2:255", "96:1"]);
  });

  it("2. layer separation: contemporary or psychological wording never stays in layers 1-4", async () => {
    const { input, c } = await ctx();
    const x = input.facts.crossRefs[0];
    const r = validateReport(
      raw({
        L1: { items: [{ text: "للآية أثر نفسي على القارئ المعاصر.", evidence: ["verse:96:1"] }], occasion: { status: "none_known", text: "لا يُعرف." } },
        L2: [{ text: "In modern science and psychology this means…", evidence: ["morph:96:1"] }, { text: "الجذر يدل على الجمع.", evidence: ["root:قرأ"] }],
        L3: [{ text: "الباء تفيد بعداً اجتماعياً.", evidence: ["particles"] }],
        L4: [{ ref: x.key, relation: "clarifies", shared: x.sharedRoots[0], text: "قراءة سلوكية." }],
      }),
      c,
    );
    expect(r.L1.items).toEqual([]);
    expect(r.L2.map((i) => i.text)).toEqual(["الجذر يدل على الجمع."]);
    expect(r.L3).toEqual([]);
    expect(r.L4).toEqual([]);
    expect(r.removed.layerLeak).toBe(4);
    for (const i of [...r.L1.items, ...r.L2, ...r.L3, ...r.L4]) expect(hasLensMarker(i.text)).toBe(false);
    expect(r.L5).toHaveLength(1); // the same kind of claim is allowed in layer 5
  });

  it("3. traceability: synthesis entries keep only ids of existing items; strict mode drops untraceable ones", async () => {
    const { c } = await ctx();
    const report = raw({ L7: { meaning: [{ text: "أ", from: ["L2.1", "L9.9", "L2.1"] }, { text: "ب", from: ["L4.7"] }], benefits: [{ kind: "social", text: "ج", from: [] }], open: [] } });
    const strict = validateReport(report, c);
    expect(strict.L7.meaning).toEqual([{ text: "أ", from: ["L2.1"] }]);
    expect(strict.L7.benefits).toEqual([]);
    expect(strict.removed.untraceable).toBe(2);
    const loose = validateReport(report, { ...c, strict: false });
    expect(loose.L7.meaning.map((m) => m.from)).toEqual([["L2.1"], []]);
  });

  it("4. grounding: strict mode removes items whose evidence is not a supplied document", async () => {
    const { c } = await ctx();
    const report = raw({ L2: [{ text: "بلا شاهد.", evidence: [] }, { text: "شاهد مختلق.", evidence: ["lisan-al-arab:12"] }, { text: "موثق.", evidence: ["root:قرأ", "made-up"] }] });
    const strict = validateReport(report, c);
    expect(strict.L2).toHaveLength(1);
    expect(strict.L2[0].evidence).toEqual([{ id: "root:قرأ", ok: true }, { id: "made-up", ok: false }]);
    expect(strict.removed.ungrounded).toBe(2);
    expect(validateReport(report, { ...c, strict: false }).L2).toHaveLength(3);
  });

  it("switching the contemporary layer off removes it whatever the model returned", async () => {
    const { c } = await ctx({ lenses: false });
    const r = validateReport(raw(), c);
    expect(r.L5).toBeNull();
    expect(r.L7.benefits).toEqual([]); // it rested only on L5.1
  });

  it("parses replies and rejects invalid ones", () => {
    const body = JSON.stringify(raw());
    expect(parseRawReport("```json\n" + body + "\n```")).toEqual(raw());
    expect(parseRawReport("sorry")).toBeNull();
    expect(parseRawReport(JSON.stringify({ ...raw(), L4: [{ ref: "البقرة", relation: "clarifies", shared: "قرأ", text: "x" }] }))).toBeNull();
    expect(parseRawReport(JSON.stringify({ ...raw(), L5: [{ lens: "astrology", confidence: "induction", text: "x" }] }))).toBeNull();
  });
});

describe("prompt and export", () => {
  it("the prompt states the integrity rules and the request carries the options", async () => {
    for (const rule of ["Never invent a narration", "Never cite a verse that is not a candidate", "go in L5 and nowhere else", "name no scholar and no book", "do not quote or cite any dictionary"])
      expect(REPORT_SYSTEM).toContain(rule);
    const input = (await buildAnalysisInput({ ...base, lenses: false }))!;
    const turn = buildReportTurn({ params: { ...base, lenses: false }, facts: input.facts, docs: input.docs });
    expect(turn).toContain('<scope kind="verse" range="96:1" />');
    expect(turn).toContain("<contemporary_layer>off</contemporary_layer>");
    expect(turn).toContain("<strict_grounding>on</strict_grounding>");
    expect(turn).toContain('<document id="xref:');
  });

  it("exports Markdown with and without commentary", async () => {
    const input = (await buildAnalysisInput(base))!;
    const empty = reportToMarkdown(base, input.facts, null);
    expect(empty).toContain("# تقرير تحليل: العلق 96:1");
    expect(empty).toContain("لم يُولَّد الشرح بعد");
    const c = { docIds: new Set(input.docs.map((d) => d.id)), crossRefs: input.facts.crossRefs, verseCounts: await getVerseCounts(), lenses: true, strict: true };
    const md = reportToMarkdown(base, input.facts, { report: validateReport(raw(), c), model: "m", verification: "draft", createdAt: "" });
    expect(md).toContain("**L2.1** ٱقْرَأْ: فعل أمر من الجذر ق ر أ. _[morph:96:1]_");
    expect(md).toContain("## الطبقة ٧: الخلاصة");
    expect(md).toContain("_(L2.1)_");
  });
});
