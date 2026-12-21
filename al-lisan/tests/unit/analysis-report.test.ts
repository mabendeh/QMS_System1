import { describe, expect, it } from "vitest";
import {
  buildReportTurn,
  hasAttributionMarker,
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
import { buildAnalysisInput, getVerseCounts, type Passage } from "@/lib/analysis/report-input";
import { getVerses } from "@/lib/quran/data";
import { NO_VERIFIED_SOURCE } from "@/lib/shahrour/library";

const base: AnalysisParams = { surah: 96, from: 1, to: 1, window: 3, depth: "deep", lenses: true, strict: true, locale: "ar" };
const at = (surah: number, from: number, to = from, over: Partial<AnalysisParams> = {}): AnalysisParams => ({ ...base, surah, from, to, ...over });

const raw = (over: Partial<RawReport> = {}): RawReport => ({
  M1: { words: [{ ref: "96:1", position: 1, role: "فعل أمر", meaning: "اقرأ" }], notes: [{ label: "بِ", text: "حرف جر.", evidence: ["particles"] }] },
  M2: [{ label: "ٱقْرَأْ", text: "من الجذر ق ر أ.", evidence: ["root:قرأ"] }],
  M3: [],
  M4: [],
  M5: [{ principle: "non_synonymy", text: "تطبيق لأداة نفي الترادف.", evidence: [] }],
  M6: { disagreement: false, crux: "", positions: [] },
  M7: { applies: false, type: null, lower: "", upper: "", reasoning: "لا حكم تشريعي.", classical: "" },
  M8: { items: [{ kind: "observation", text: "مطلع السورة.", evidence: ["verse:96:1"] }], occasion: { status: "none_known", text: "لا يُعرف." } },
  M9: [{ basis: "personal_reflection", text: "قراءة نفسية معاصرة.", evidence: [] }],
  M10: { concept: [{ text: "الأمر بالقراءة.", from: ["M2.1"] }], steps: [{ text: "الجذر ثم السياق.", from: ["M2.1", "M8.1"] }], open: [] },
  S: { gist: "", points: [] },
  ...over,
});

const ctxFor = async (p: AnalysisParams, over = {}) => {
  const input = (await buildAnalysisInput(p))!;
  return { input, c: { docIds: new Set(input.docs.map((d) => d.id)), facts: input.facts, verseCounts: await getVerseCounts(), lenses: p.lenses, strict: p.strict, ...over } };
};

describe("request", () => {
  it("normalizes parameters and rejects ranges that do not exist", async () => {
    const counts = await getVerseCounts();
    expect(normalizeParams({ surah: "96", from: "1" }, counts)).toEqual(base);
    expect(normalizeParams({ surah: "2", from: "255", to: "257", window: "9", depth: "research", lenses: "0", strict: "0", locale: "en" }, counts)).toEqual({
      surah: 2, from: 255, to: 257, window: 5, depth: "research", lenses: false, strict: false, locale: "en",
    });
    for (const bad of [{ surah: "96", from: "20" }, { surah: "115", from: "1" }, { surah: "2", from: "5", to: "3" }, { surah: "abc" }]) expect(normalizeParams(bad, counts)).toBeNull();
  });
  it("names the scope and gives each request its own cache key", () => {
    expect(scopeKind({ from: 1, to: 1 }, 19)).toBe("verse");
    expect(scopeKind({ from: 1, to: 5 }, 19)).toBe("passage");
    expect(scopeKind({ from: 1, to: 19 }, 19)).toBe("surah");
    expect(reportKey(base)).toBe("v2|96:1-1|w3|deep|c1|s1|ar");
    expect(reportKey({ ...base, lenses: false })).not.toBe(reportKey(base));
  });
});

describe("evidence for the six validation passages", () => {
  const textOk = async (keys: string[], texts: { key: string; text: string }[]) => {
    for (const k of keys) {
      const [s, a] = k.split(":").map(Number);
      expect(texts.find((v) => v.key === k)?.text, k).toBe((await getVerses(s))[a - 1].text);
    }
  };

  it("النبي والرسول (33:40): text, both terms found, the pair raised with its counts", async () => {
    const { facts, docs } = (await buildAnalysisInput(at(33, 40)))!;
    await textOk(["33:40"], facts.verses);
    const pair = facts.pairs.find((p) => p.id === "nabi-rasul")!;
    expect(pair).toMatchObject({ inRange: "both", a: { count: 75 }, b: { count: 332 } });
    expect(pair.together).toBeGreaterThan(5);
    expect(facts.concepts).toContain("nubuwwa-risala");
    expect(docs.map((d) => d.id)).toEqual(expect.arrayContaining(["pair:nabi-rasul", "shahrour:nubuwwa-risala", "morph:33:40"]));
  });

  it("الكتاب والقرآن (15:1, 15:87): both concepts, the Mathani, and the pair", async () => {
    const one = (await buildAnalysisInput(at(15, 1)))!.facts;
    expect(one.pairs.find((p) => p.id === "kitab-quran")?.inRange).toBe("both");
    expect(one.concepts).toEqual(expect.arrayContaining(["kitab", "quran"]));
    const mathani = (await buildAnalysisInput(at(15, 87)))!.facts;
    expect(mathani.concepts).toEqual(expect.arrayContaining(["quran", "sab-mathani"]));
  });

  it("الإيمان والإسلام (49:14): the pair is raised with both terms in the verse", async () => {
    const { facts } = (await buildAnalysisInput(at(49, 14)))!;
    await textOk(["49:14"], facts.verses);
    expect(facts.pairs.find((p) => p.id === "iman-islam")?.inRange).toBe("both");
  });

  it("آيات الحدود (4:11, 2:229): a documented example is flagged, an undocumented one is not", async () => {
    const inherit = (await buildAnalysisInput(at(4, 11)))!;
    expect(inherit.facts.limitExample).toEqual({ type: "lower_upper", verses: ["4:11", "4:12"] });
    expect(inherit.facts.concepts).toContain("limits");
    expect(inherit.docs.find((d) => d.id === "shahrour:limits-cases")?.content).toContain('usually associated with the case "lower_upper"');
    const divorce = (await buildAnalysisInput(at(2, 229)))!;
    expect(divorce.facts.limitExample).toBeNull();
    expect(divorce.facts.concepts).toContain("limits"); // the word حدود occurs, and 2:229 is a central verse of the concept
    expect(divorce.docs.find((d) => d.id === "shahrour:limits-cases")?.content).toContain("any classification is an application");
  });

  it("النفس (91:7-10) and creation (23:12-14): passage scope, tartil candidates really share roots", async () => {
    for (const p of [at(91, 7, 10), at(23, 12, 14)]) {
      const { facts } = (await buildAnalysisInput(p))!;
      expect(facts.kind).toBe("passage");
      await textOk(facts.verses.map((v) => v.key), facts.verses);
      expect(facts.crossRefs.length).toBeGreaterThan(3);
      for (const c of facts.crossRefs) {
        expect(facts.verses.some((v) => v.key === c.key)).toBe(false);
        const target = (await getVerses(c.surah))[c.ayah - 1];
        expect(target.text).toBe(c.text);
        for (const r of c.sharedRoots) expect(target.words[c.positions[r] - 1].root).toBe(r);
      }
      expect(facts.terms.length).toBeGreaterThan(0);
      for (const t of facts.terms) expect(t.meccan + t.medinan).toBe(t.verses);
    }
    expect((await buildAnalysisInput(at(91, 7, 10)))!.facts.roots.map((r) => r.root)).toContain("نفس");
    expect((await buildAnalysisInput(at(23, 12, 14)))!.facts.roots.map((r) => r.root)).toContain("خلق");
  });

  it("no document presents a quotation of Shahrour unless a verified passage is supplied", async () => {
    const plain = (await buildAnalysisInput(at(3, 7)))!;
    expect(plain.facts.verifiedPassages).toBe(0);
    for (const d of plain.docs.filter((x) => x.id.startsWith("shahrour:"))) {
      expect(d.title).toContain("not a quotation");
      expect(/[«»“”]/.test(d.content)).toBe(false);
    }
    const passage: Passage = { id: "p1", work: "kitab-quran", edition: "ط1", chapter: "الباب الأول", page: "51", quotation: "نص تجريبي", summary: "ملخص", verses: ["3:7"], concept: null };
    const withP = (await buildAnalysisInput(at(3, 7), { passages: [passage, { ...passage, id: "p2", verses: ["2:255"] }] }))!;
    expect(withP.facts.verifiedPassages).toBe(1);
    expect(withP.docs.find((d) => d.id === "passage:p1")?.title).toContain("p. 51");
  });

  it("a whole long surah: no word table, never cites itself", async () => {
    const long = (await buildAnalysisInput(at(2, 1, 286)))!;
    expect(long.facts.kind).toBe("surah");
    expect(long.facts.detail).toBe(false);
    expect(long.facts.crossRefs.every((c) => c.surah !== 2)).toBe(true);
  }, 60000);

  it("edge cases: a refrain verse is flagged; a one-word verse still works", async () => {
    expect((await buildAnalysisInput(at(55, 13)))!.facts.refrains).toEqual([{ key: "55:13", count: 31 }]);
    expect((await buildAnalysisInput(at(55, 1)))!.facts.words).toHaveLength(1);
  });
});

describe("checks on the model's reply", () => {
  it("keeps a clean report and gives items stable ids", async () => {
    const { c } = await ctxFor(base);
    const r = validateReport(raw(), c);
    expect(r.M1.words[0]).toMatchObject({ id: "W.1", ref: "96:1", position: 1 });
    expect(r.M2[0]).toMatchObject({ id: "M2.1", evidence: [{ id: "root:قرأ", ok: true }] });
    expect(r.M10.steps[0].from).toEqual(["M2.1", "M8.1"]);
    expect(Object.values(r.removed).every((n) => n === 0)).toBe(true);
  });

  it("references: words outside the range, unknown verses and non-candidate tartil verses are removed", async () => {
    const { input, c } = await ctxFor(base);
    const good = input.facts.crossRefs[0];
    const r = validateReport(
      raw({
        M1: { words: [{ ref: "96:1", position: 1, role: "", meaning: "أ" }, { ref: "96:1", position: 99, role: "", meaning: "ب" }, { ref: "2:255", position: 1, role: "", meaning: "ج" }], notes: [] },
        M2: [{ text: "انظر 2:300.", evidence: ["root:قرأ"] }],
        M4: [
          { ref: good.key, relation: "clarifies", shared: [...good.sharedRoots[0]].join(" "), concept: "x", similarities: "", differences: "", contribution: "y" },
          { ref: "2:255", relation: "contrasts", shared: "قرأ", concept: "x", similarities: "", differences: "", contribution: "y" },
        ],
      }),
      c,
    );
    expect(r.M1.words.map((w) => w.position)).toEqual([1]);
    expect(r.M2).toEqual([]);
    expect(r.M4).toHaveLength(1);
    expect(r.M4[0]).toMatchObject({ ref: good.key, shared: good.sharedRoots[0], position: good.positions[good.sharedRoots[0]] });
    expect(r.removed).toMatchObject({ badReference: 3, badCrossRef: 1 });
    expect(referencesIn("بين 2:255 و 96:1-5 والساعة 10:30:00")).toEqual(["2:255", "96:1"]);
  });

  it("synonymy verdicts are kept only for pairs the evidence raised", async () => {
    const { c } = await ctxFor(at(33, 40));
    const r = validateReport(
      raw({
        M1: { words: [], notes: [] },
        M3: [
          { pair: "nabi-rasul", verdict: "plausible", text: "اختبار.", evidence: ["pair:nabi-rasul"] },
          { pair: "khawf-khashya", verdict: "established", text: "ليس في الآية.", evidence: ["pair:nabi-rasul"] },
          { pair: "nabi-rasul", verdict: "established", text: "مكرر.", evidence: ["pair:nabi-rasul"] },
        ],
        M8: { items: [], occasion: { status: "none_known", text: "لا." } },
        M10: { concept: [], steps: [], open: [] },
      }),
      c,
    );
    expect(r.M3.map((x) => [x.pair, x.verdict])).toEqual([["nabi-rasul", "plausible"]]);
    expect(r.removed.badPair).toBe(2);
  });

  it("separation: contemporary or scientific wording never stays in the textual modes", async () => {
    const { c } = await ctxFor(base);
    const r = validateReport(
      raw({
        M2: [{ text: "In modern science this means…", evidence: ["root:قرأ"] }, { text: "الجذر يدل على الجمع.", evidence: ["root:قرأ"] }],
        M8: { items: [{ kind: "observation", text: "للآية أثر نفسي.", evidence: ["verse:96:1"] }, { kind: "interpretation", text: "قراءة معاصرة مسموحة هنا.", evidence: [] }], occasion: { status: "none_known", text: "لا." } },
        M10: { concept: [], steps: [], open: [] },
      }),
      c,
    );
    expect(r.M2.map((i) => i.text)).toEqual(["الجذر يدل على الجمع."]);
    expect(r.M8.items.map((i) => i.kind)).toEqual(["interpretation"]);
    expect(r.removed.layerLeak).toBe(2);
    expect(r.M9).toHaveLength(1);
  });

  it("attribution: an invented quotation or page reference of Shahrour is removed", async () => {
    const { c } = await ctxFor(at(3, 7));
    const r = validateReport(
      raw({
        M1: { words: [], notes: [] },
        M5: [
          { principle: "book_quran", text: "قال شحرور في هذه الآية إن المحكم هو الرسالة.", evidence: ["shahrour:muhkam-mutashabih"] },
          { principle: "book_quran", text: "يرى أن «أم الكتاب» هي الأحكام (الكتاب والقرآن، ص 51).", evidence: ["shahrour:umm-al-kitab"] },
          { principle: "muhkam_mutashabih", text: "بتطبيق أداة المحكم والمتشابه على الآية يظهر أن…", evidence: ["shahrour:muhkam-mutashabih"] },
        ],
        M6: { disagreement: true, crux: "تعريف المحكم", positions: [{ school: "shahrour_framework", text: "يقول شحرور: المحكم هو الرسالة." }, { school: "classical", text: "المحكم ما اتضح معناه." }] },
        M7: { applies: true, type: "lower", lower: "", upper: "", reasoning: "كما في ص 120 من كتابه.", classical: "" },
        M8: { items: [], occasion: { status: "none_known", text: "لا." } },
        M10: { concept: [], steps: [], open: [] },
      }),
      c,
    );
    expect(r.M5.map((x) => x.principle)).toEqual(["muhkam_mutashabih"]);
    expect(r.M6.positions.map((p) => p.school)).toEqual(["classical"]);
    expect(r.M7.applies).toBe(false);
    expect(r.removed.badAttribution).toBe(4);
    expect(hasAttributionMarker("p. 51")).toBe(true);
    expect(hasAttributionMarker("الآية 2:255 تشير")).toBe(false);
  });

  it("attribution: a statement citing a verified passage is kept", async () => {
    const passage: Passage = { id: "p1", work: "kitab-quran", edition: null, chapter: null, page: "51", quotation: null, summary: "ملخص", verses: ["3:7"], concept: null };
    const input = (await buildAnalysisInput(at(3, 7), { passages: [passage] }))!;
    const r = validateReport(
      raw({ M1: { words: [], notes: [] }, M5: [{ principle: "muhkam_mutashabih", text: "قال شحرور (ص 51) إن…", evidence: ["passage:p1"] }], M8: { items: [], occasion: { status: "none_known", text: "لا." } }, M10: { concept: [], steps: [], open: [] } }),
      { docIds: new Set(input.docs.map((d) => d.id)), facts: input.facts, verseCounts: await getVerseCounts(), lenses: true, strict: true },
    );
    expect(r.M5).toHaveLength(1);
  });

  it("a framework position needs a library concept in the range", async () => {
    const { c } = await ctxFor(at(112, 1));
    expect(c.facts.concepts).toEqual([]);
    const r = validateReport(raw({ M1: { words: [], notes: [] }, M2: [], M6: { disagreement: true, crux: "x", positions: [{ school: "shahrour_framework", text: "في إطاره…" }] }, M8: { items: [], occasion: { status: "none_known", text: "لا." } }, M10: { concept: [], steps: [], open: [] } }), c);
    expect(r.M6.positions).toEqual([]);
  });

  it("traceability and grounding in strict mode", async () => {
    const { c } = await ctxFor(base);
    const report = raw({
      M2: [{ text: "بلا شاهد.", evidence: [] }, { text: "شاهد مختلق.", evidence: ["lisan-al-arab:12"] }, { text: "موثق.", evidence: ["root:قرأ", "made-up"] }],
      M10: { concept: [{ text: "أ", from: ["M2.3", "M9.9"] }], steps: [{ text: "ب", from: [] }], open: [] },
    });
    const strict = validateReport(report, c);
    expect(strict.M2.map((i) => i.id)).toEqual(["M2.3"]);
    expect(strict.M2[0].evidence).toEqual([{ id: "root:قرأ", ok: true }, { id: "made-up", ok: false }]);
    expect(strict.M10.concept).toEqual([{ text: "أ", from: ["M2.3"] }]);
    expect(strict.M10.steps).toEqual([]);
    expect(strict.removed).toMatchObject({ ungrounded: 2, untraceable: 1 });
    const loose = validateReport(report, { ...c, strict: false });
    expect(loose.M2).toHaveLength(3);
  });

  it("switching reflection off removes mode 9 whatever the model returned", async () => {
    const { c } = await ctxFor(base, { lenses: false });
    expect(validateReport(raw(), c).M9).toBeNull();
  });

  it("parses replies and rejects invalid ones", () => {
    const body = JSON.stringify(raw());
    expect(parseRawReport("```json\n" + body + "\n```")).toEqual(raw());
    expect(parseRawReport("sorry")).toBeNull();
    expect(parseRawReport(JSON.stringify({ ...raw(), M3: [{ pair: "x", verdict: "certain", text: "x" }] }))).toBeNull();
    expect(hasLensMarker("علم الأحياء")).toBe(true);
  });
});

describe("prompt and export", () => {
  it("the prompt carries the integrity rules and the options", async () => {
    for (const rule of ["Never invent a narration", "Never cite a verse that is not a candidate", "never say or imply that he said", "Do not manufacture a difference", "never say that science proves"])
      expect(REPORT_SYSTEM).toContain(rule);
    const p = at(33, 40, 40, { lenses: false });
    const input = (await buildAnalysisInput(p))!;
    const turn = buildReportTurn({ params: p, facts: input.facts, docs: input.docs });
    expect(turn).toContain('<scope kind="verse" range="33:40" />');
    expect(turn).toContain("<reflection_mode>off</reflection_mode>");
    expect(turn).toContain("<verified_shahrour_passages>0</verified_shahrour_passages>");
    expect(turn).toContain('<document id="pair:nabi-rasul"');
  });

  it("exports Markdown with the fixed disclosure when no verified passage exists", async () => {
    const { input, c } = await ctxFor(base);
    const empty = reportToMarkdown(base, input.facts, null, NO_VERIFIED_SOURCE);
    expect(empty).toContain("# تقرير تحليل: العلق 96:1");
    expect(empty).toContain(NO_VERIFIED_SOURCE.ar);
    const md = reportToMarkdown(base, input.facts, { report: validateReport(raw(), c), model: "m", verification: "draft", createdAt: "" }, NO_VERIFIED_SOURCE);
    expect(md).toContain("## كيف وصلنا إلى المعنى؟");
    expect(md).toContain("1. الجذر ثم السياق. _(M2.1, M8.1)_");
  });
});

describe("the gist (S)", () => {
  it("keeps a grounded gist and traced points, drops untraceable points and attributions", async () => {
    const { validateReport: v } = await import("@/lib/analysis/report");
    const { c } = await ctxFor(base);
    const r = v(
      {
        ...raw(),
        S: {
          gist: "الآية تأمر بالقراءة باسم الرب الخالق.",
          points: [
            { text: "الجذر قرأ يدل على الجمع.", from: ["M2.1"] },
            { text: "نقطة بلا أساس.", from: [] },
            { text: "قال شحرور إن القراءة…", from: ["M2.1"] },
          ],
        },
      },
      c,
    );
    expect(r.S?.gist).toBe("الآية تأمر بالقراءة باسم الرب الخالق.");
    expect(r.S?.points.map((p) => p.text)).toEqual(["الجذر قرأ يدل على الجمع."]);
  });

  it("removes a gist that cites a verse that does not exist", async () => {
    const { validateReport: v } = await import("@/lib/analysis/report");
    const { c } = await ctxFor(base);
    const r = v({ ...raw(), S: { gist: "كما في 200:1.", points: [] } }, c);
    expect(r.S?.gist).toBe("");
  });
});

describe("evidence highlights (no AI)", () => {
  it("ranks the rarest roots and finds the closest verse for 33:40", async () => {
    const { highlights } = await import("@/lib/analysis/highlights");
    const input = (await buildAnalysisInput(at(33, 40)))!;
    const h = highlights(input.facts);
    expect(h.rare[0].root).toBe("ختم");
    expect(h.rare[0].inQuran).toBe(8);
    for (let i = 1; i < h.rare.length; i++) expect(h.rare[i].inQuran).toBeGreaterThanOrEqual(h.rare[i - 1].inQuran);
    expect(h.pairs.map((p) => p.id)).toContain("nabi-rasul");
    expect(h.strongest && input.facts.crossRefs.some((c) => c.key === h.strongest!.key)).toBe(true);
  });
});
