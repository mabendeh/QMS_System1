import { z } from "zod";

/**
 * The analysis engine: a verse, a passage or a whole surah read in ten modes, built on
 * linguistic deconstruction, the testing of synonymy, thematic tartil and the framework of
 * Muhammad Shahrour (presented as his framework, never as consensus).
 *
 * Two kinds of content, never mixed:
 *  - FACTS: computed from the corpus on the server (text, context, roots, particles,
 *    cross-reference candidates). No model is involved; they are always shown.
 *  - COMMENTARY: written by the model in ten modes, then checked by `validateReport`
 *    before anything is shown or saved.
 *
 * This file is pure (no I/O) so the schema, the prompt and every check can be unit-tested.
 */

// ---------- Request ----------

export const DEPTHS = ["quick", "deep", "research"] as const;
export type Depth = (typeof DEPTHS)[number];

export type AnalysisParams = {
  surah: number;
  from: number;
  to: number;
  /** Context verses before and after the range (same surah). */
  window: number;
  depth: Depth;
  /** Mode 9 (reflection, application and contemporary knowledge) on or off. */
  lenses: boolean;
  /** Every item must carry verifiable evidence, or it is removed. */
  strict: boolean;
  locale: "ar" | "en";
};

export const DEPTH_LIMITS: Record<Depth, { items: number; crossRefs: number; roots: number; maxTokens: number }> = {
  quick: { items: 3, crossRefs: 6, roots: 8, maxTokens: 9000 },
  deep: { items: 5, crossRefs: 12, roots: 16, maxTokens: 16000 },
  research: { items: 8, crossRefs: 20, roots: 24, maxTokens: 24000 },
};

export const scopeKind = (p: Pick<AnalysisParams, "from" | "to">, surahVerses: number) =>
  p.from === 1 && p.to === surahVerses && surahVerses > 1 ? "surah" : p.from === p.to ? "verse" : "passage";

/** Stable cache key: the same request always maps to the same saved report. */
export const reportKey = (p: AnalysisParams) =>
  `v2|${p.surah}:${p.from}-${p.to}|w${p.window}|${p.depth}|c${p.lenses ? 1 : 0}|s${p.strict ? 1 : 0}|${p.locale}`;

/** Parse and clamp request parameters. Returns null when the range is not a real range of the surah. */
export function normalizeParams(
  raw: { surah?: unknown; from?: unknown; to?: unknown; window?: unknown; depth?: unknown; lenses?: unknown; strict?: unknown; locale?: unknown },
  verseCounts: number[],
): AnalysisParams | null {
  const int = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN);
  const flag = (v: unknown, dflt: boolean) => (v === undefined || v === null || v === "" ? dflt : v === true || v === "1" || v === "true" || v === "on");
  const surah = int(raw.surah);
  if (!Number.isInteger(surah) || surah < 1 || surah > verseCounts.length) return null;
  const count = verseCounts[surah - 1];
  const from = raw.from === undefined || raw.from === "" ? 1 : int(raw.from);
  const to = raw.to === undefined || raw.to === "" ? from : int(raw.to);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > count) return null;
  const w = int(raw.window);
  return {
    surah,
    from,
    to,
    window: Number.isInteger(w) ? Math.min(Math.max(w, 0), 5) : 3,
    depth: DEPTHS.includes(raw.depth as Depth) ? (raw.depth as Depth) : "deep",
    lenses: flag(raw.lenses, true),
    strict: flag(raw.strict, true),
    locale: raw.locale === "en" ? "en" : "ar",
  };
}

// ---------- Facts (computed, no model) ----------

export type Term = { ar: string; en: string };

export type Facts = {
  kind: "verse" | "passage" | "surah";
  surah: { number: number; nameAr: string; transliteration: string; revelation: "meccan" | "medinan"; verses: number };
  verses: { key: string; ayah: number; text: string }[];
  before: { key: string; ayah: number; text: string }[];
  after: { key: string; ayah: number; text: string }[];
  /** Word-by-word table; empty for large ranges (see `detail`). */
  words: { key: string; position: number; text: string; root: string | null; lemma: string | null; pos: Term; morphology: Term; pattern: string | null; inQuran: number | null }[];
  /** True when the range is small enough for the word-by-word table. */
  detail: boolean;
  roots: { root: string; inScope: number; inQuran: number }[];
  particles: { form: string; label: Term; lemma: string | null; count: number; at: { key: string; position: number }[] }[];
  /** Thematic tartil, per key term: where else the root occurs. */
  terms: { root: string; verses: number; meccan: number; medinan: number; sample: string[] }[];
  /** Verses outside the range that share roots with it: the only verses mode 4 may cite. */
  crossRefs: { key: string; surah: number; ayah: number; text: string; sharedRoots: string[]; positions: Record<string, number> }[];
  /** Verses of the range that occur word for word elsewhere. */
  refrains: { key: string; count: number }[];
  /** Synonymy questions raised by the range: pairs of which at least one term occurs in it, with counted usage. */
  pairs: { id: string; a: { label: string; count: number; verses: number }; b: { label: string; count: number; verses: number }; together: number; inRange: "a" | "b" | "both" }[];
  /** Ids of the library concepts (Shahrour's framework) whose term or example verse is in the range. */
  concepts: string[];
  /** Set when a verse of the range is one of the examples associated with a case of the theory of limits. */
  limitExample: { type: string; verses: string[] } | null;
  /** Number of verified passages of Shahrour's books indexed for this range. */
  verifiedPassages: number;
};

// ---------- Commentary (model output) ----------

const text = z.string().trim().min(1).max(4000);
const short = z.string().trim().max(600).default("");
const evidence = z.array(z.string().trim().min(1).max(80)).max(12).default([]);
const item = z.object({ label: z.string().trim().max(120).optional(), text, evidence });
const from = z.array(z.string().max(12)).max(12).default([]);
const ref = z.string().regex(/^\d{1,3}:\d{1,3}$/);

export const VERDICTS = ["established", "plausible", "disputed", "speculative", "not_established"] as const;
export const RELATIONS = ["clarifies", "contrasts", "develops", "parallels"] as const;
export const PRINCIPLES = ["linguistic_method", "non_synonymy", "tartil", "book_quran", "nubuwwa_risala", "muhkam_mutashabih", "limits", "contemporary_reading"] as const;
export const SCHOOLS = ["classical", "linguistic", "shahrour_framework", "other_modern"] as const;
export const LIMITS = ["lower", "upper", "lower_upper", "single_point", "approach", "positive_negative"] as const;
export const KINDS = ["observation", "interpretation"] as const;
export const BASES = ["explicit_text", "linguistic", "interpretive", "personal_reflection", "scientific_research"] as const;

export const RawReportSchema = z.object({
  M1: z.object({
    words: z.array(z.object({ ref, position: z.number().int().min(1).max(300), role: short, meaning: text })).max(170).default([]),
    notes: z.array(item).max(20).default([]),
  }),
  M2: z.array(item).max(30).default([]),
  M3: z.array(z.object({ pair: z.string().trim().min(1).max(40), verdict: z.enum(VERDICTS), text, evidence })).max(12).default([]),
  M4: z.array(z.object({ ref, relation: z.enum(RELATIONS), shared: z.string().trim().min(1).max(12), concept: short, similarities: short, differences: short, contribution: text })).max(30).default([]),
  M5: z.array(z.object({ principle: z.enum(PRINCIPLES), text, evidence })).max(12).default([]),
  M6: z.object({
    disagreement: z.boolean(),
    crux: z.string().trim().max(2000).default(""),
    positions: z.array(z.object({ school: z.enum(SCHOOLS), text })).max(8).default([]),
  }),
  M7: z.object({
    applies: z.boolean(),
    type: z.enum(LIMITS).nullish(),
    lower: short,
    upper: short,
    reasoning: z.string().trim().max(3000).default(""),
    classical: z.string().trim().max(2000).default(""),
  }),
  M8: z.object({
    items: z.array(z.object({ kind: z.enum(KINDS), text, evidence })).max(20).default([]),
    occasion: z.object({ status: z.enum(["reported", "none_known"]), text }),
  }),
  M9: z.array(z.object({ basis: z.enum(BASES), text, evidence })).max(20).default([]),
  M10: z.object({
    concept: z.array(z.object({ text, from })).max(12).default([]),
    steps: z.array(z.object({ text, from })).max(16).default([]),
    open: z.array(text).max(10).default([]),
  }),
  /** The gist, written last, for a general reader: what the range means and what the analysis found. */
  S: z
    .object({
      gist: z.string().trim().max(1500).default(""),
      points: z.array(z.object({ text, from })).max(6).default([]),
    })
    .default({ gist: "", points: [] }),
});
export type RawReport = z.infer<typeof RawReportSchema>;

type Ev = { id: string; ok: boolean }[];
type Checked = { id: string; label?: string; text: string; evidence: Ev };
type Traced = { text: string; from: string[] };

/** The commentary as shown: every item has a stable id, checked evidence and checked references. */
export type Report = {
  M1: { words: { id: string; ref: string; position: number; role: string; meaning: string }[]; notes: Checked[] };
  M2: Checked[];
  M3: { id: string; pair: string; verdict: (typeof VERDICTS)[number]; text: string; evidence: Ev }[];
  M4: { id: string; ref: string; relation: (typeof RELATIONS)[number]; shared: string; position: number; concept: string; similarities: string; differences: string; contribution: string }[];
  M5: { id: string; principle: (typeof PRINCIPLES)[number]; text: string; evidence: Ev }[];
  M6: { disagreement: boolean; crux: string; positions: { school: (typeof SCHOOLS)[number]; text: string }[] };
  M7: { applies: boolean; type: (typeof LIMITS)[number] | null; lower: string; upper: string; reasoning: string; classical: string };
  M8: { items: (Checked & { kind: (typeof KINDS)[number] })[]; occasion: { status: "reported" | "none_known"; text: string } };
  /** null when the reflection mode was switched off. */
  M9: { id: string; basis: (typeof BASES)[number]; text: string; evidence: Ev }[] | null;
  M10: { concept: Traced[]; steps: Traced[]; open: string[] };
  /** The gist and key findings; absent on reports made before it existed. */
  S?: { gist: string; points: Traced[] };
  /** What the checks removed, so the reader can see the commentary was filtered. */
  removed: { ungrounded: number; layerLeak: number; badReference: number; badCrossRef: number; badPair: number; badAttribution: number; untraceable: number };
};

export type StoredReport = { report: Report; model: string; verification: "draft" | "reviewed"; createdAt: string };

/**
 * Markers of a contemporary / psychological / social / scientific reading. An item of the
 * textual modes (1-4 and the observations of mode 8) that contains one is removed: such
 * claims belong to mode 9 only. This is a wording check, deliberately strict. (No \b here:
 * JavaScript word boundaries do not apply to Arabic letters.)
 */
export const LENS_MARKERS =
  /علم النفس|نفسي[ةاً]|النفسي|(?:أثر|بعد|بعداً|جانب|معنى|تحليل) نفسي|سيكولوج|سلوكي|اجتماعي|علم الاجتماع|سنن كوني|السنن الكونية|معاصر|العصر الحديث|العلم الحديث|علم الأعصاب|الفيزياء|علم الأحياء|psycholog|sociolog|neuroscien|behaviou?ral|contemporary|modern science|modern reader|today's world|physics|biolog/i;

export const hasLensMarker = (s: string) => LENS_MARKERS.test(s);

/**
 * Markers of a quotation or a page reference. Unless it cites a verified passage of his books
 * (a `passage:` document), an item of mode 5, a "Shahrour" position in mode 6 or the limits
 * reasoning that looks like a quotation or cites a page is removed: it could only be invented.
 */
export const ATTRIBUTION_MARKERS = /[«»“”"]|(?:^|\s)ص\s*\.?\s*[\d٠-٩]|صفحة\s*[\d٠-٩]|\bp{1,2}\.\s*\d|\bpage\s+\d|قال شحرور|يقول شحرور|Shahrou?r (?:says|writes|said|wrote|states)/i;

export const hasAttributionMarker = (s: string) => ATTRIBUTION_MARKERS.test(s);

/** Verse references written as digits (s:a) inside free text. */
export function referencesIn(s: string): string[] {
  return [...s.matchAll(/(?<![\d:])(\d{1,3}):(\d{1,3})(?![\d:])/g)].map((m) => `${Number(m[1])}:${Number(m[2])}`);
}

export const isRealVerse = (r: string, verseCounts: number[]) => {
  const [s, a] = r.split(":").map(Number);
  return Number.isInteger(s) && s >= 1 && s <= verseCounts.length && a >= 1 && a <= verseCounts[s - 1];
};

/**
 * Check the model's reply against the facts and return what may be shown.
 *  1. References: a tartil verse must be one of the supplied candidates and share the stated
 *     root with it; a word must be a word of the range; a synonymy verdict must be about a
 *     supplied pair; any s:a written in free text must be a real verse.
 *  2. Separation: no contemporary or scientific wording in the textual modes.
 *  3. Attribution: nothing that looks like a quotation of, or a page reference to, Shahrour.
 *  4. Traceability: every entry of the research trail names the items it rests on.
 *  5. Grounding: evidence ids are checked against the supplied documents; in strict mode a
 *     textual item without any verified evidence is removed.
 */
export function validateReport(
  raw: RawReport,
  ctx: { docIds: Set<string>; facts: Pick<Facts, "crossRefs" | "pairs" | "concepts" | "verses" | "words" | "detail">; verseCounts: number[]; lenses: boolean; strict: boolean },
): Report {
  const removed = { ungrounded: 0, layerLeak: 0, badReference: 0, badCrossRef: 0, badPair: 0, badAttribution: 0, untraceable: 0 };
  const refsOk = (...parts: (string | undefined)[]) => parts.every((s) => referencesIn(s ?? "").every((r) => isRealVerse(r, ctx.verseCounts)));
  const check = (ev: string[]): Ev => [...new Set(ev)].map((id) => ({ id, ok: ctx.docIds.has(id) }));

  /** Common filter. `textual`: no lens wording, and evidence required in strict mode. */
  const pass = (texts: (string | undefined)[], ev: Ev | null, textual: boolean) => {
    if (!refsOk(...texts)) return void removed.badReference++;
    if (textual && texts.some((s) => hasLensMarker(s ?? ""))) return void removed.layerLeak++;
    if (textual && ctx.strict && ev && !ev.some((e) => e.ok)) return void removed.ungrounded++;
    return true;
  };

  const inRange = new Set(ctx.facts.verses.map((v) => v.key));
  const wordKeys = new Set(ctx.facts.words.map((w) => `${w.key}:${w.position}`));
  const words: Report["M1"]["words"] = [];
  const seenWord = new Set<string>();
  raw.M1.words.forEach((w, i) => {
    const k = `${w.ref}:${w.position}`;
    if (!inRange.has(w.ref) || (ctx.facts.detail && !wordKeys.has(k)) || seenWord.has(k)) return void removed.badReference++;
    if (!pass([w.meaning, w.role], null, true)) return;
    seenWord.add(k);
    words.push({ id: `W.${i + 1}`, ref: w.ref, position: w.position, role: w.role, meaning: w.meaning });
  });

  const list = <T extends { label?: string; text: string; evidence: string[] }>(prefix: string, rows: T[], textual: (r: T) => boolean) => {
    const out: (Omit<T, "evidence"> & { id: string; evidence: Ev })[] = [];
    rows.forEach((r, i) => {
      const ev = check(r.evidence);
      if (pass([r.text, r.label], ev, textual(r))) out.push({ ...r, id: `${prefix}.${i + 1}`, evidence: ev });
    });
    return out;
  };

  const notes = list("M1", raw.M1.notes, () => true);
  const M2 = list("M2", raw.M2, () => true);

  const pairIds = new Set(ctx.facts.pairs.map((p) => p.id));
  const seenPair = new Set<string>();
  const M3 = list("M3", raw.M3, () => true).filter((x) => {
    if (pairIds.has(x.pair) && !seenPair.has(x.pair)) return seenPair.add(x.pair), true;
    return void removed.badPair++, false;
  });

  const candidates = new Map(ctx.facts.crossRefs.map((c) => [c.key, c]));
  const M4: Report["M4"] = [];
  const seenRef = new Set<string>();
  raw.M4.forEach((x, i) => {
    const c = candidates.get(x.ref);
    const shared = x.shared.replace(/\s+/g, "");
    if (!c || !c.sharedRoots.includes(shared) || seenRef.has(x.ref)) return void removed.badCrossRef++;
    if (!pass([x.concept, x.similarities, x.differences, x.contribution], null, true)) return;
    seenRef.add(x.ref);
    M4.push({ id: `M4.${i + 1}`, ref: x.ref, relation: x.relation, shared, position: c.positions[shared] ?? 1, concept: x.concept, similarities: x.similarities, differences: x.differences, contribution: x.contribution });
  });

  // Wording that attributes a statement to him survives only when it cites a verified passage.
  const M5 = list("M5", raw.M5, () => false).filter((x) =>
    hasAttributionMarker(x.text) && !x.evidence.some((e) => e.ok && e.id.startsWith("passage:")) ? (void removed.badAttribution++, false) : true,
  );

  const positions = raw.M6.positions.filter((p) => {
    if (!refsOk(p.text)) return void removed.badReference++, false;
    // A position can be ascribed to his framework only when a library concept covers the range.
    if (p.school === "shahrour_framework" && (!ctx.facts.concepts.length || hasAttributionMarker(p.text))) return void removed.badAttribution++, false;
    return true;
  });

  const m7ok = refsOk(raw.M7.reasoning, raw.M7.classical, raw.M7.lower, raw.M7.upper) && !hasAttributionMarker(raw.M7.reasoning);
  if (!m7ok) removed[hasAttributionMarker(raw.M7.reasoning) ? "badAttribution" : "badReference"]++;

  const M8items = list("M8", raw.M8.items, (r) => r.kind === "observation");
  const occasionOk = refsOk(raw.M8.occasion.text) && !hasLensMarker(raw.M8.occasion.text);
  if (!occasionOk) removed.badReference++;

  const M9 = ctx.lenses ? list("M9", raw.M9, () => false) : null;

  const ids = new Set([...words, ...notes, ...M2, ...M3, ...M4, ...M5, ...M8items, ...(M9 ?? [])].map((x) => x.id));
  const trace = <T extends Traced>(rows: T[]) => {
    const out: T[] = [];
    for (const r of rows) {
      if (!refsOk(r.text)) {
        removed.badReference++;
        continue;
      }
      const kept = [...new Set(r.from)].filter((id) => ids.has(id));
      if (ctx.strict && !kept.length) {
        removed.untraceable++;
        continue;
      }
      out.push({ ...r, from: kept });
    }
    return out;
  };

  // The gist is prose for a general reader: it may not cite a missing verse or put words in Shahrour's mouth.
  const S = raw.S ?? { gist: "", points: [] };
  const gistOk = !S.gist || (refsOk(S.gist) && !hasAttributionMarker(S.gist));
  if (!gistOk) removed.badReference++;

  return {
    M1: { words, notes },
    M2,
    M3,
    M4,
    M5,
    M6: { disagreement: raw.M6.disagreement, crux: refsOk(raw.M6.crux) ? raw.M6.crux : "", positions },
    M7: m7ok
      ? { applies: raw.M7.applies, type: raw.M7.applies ? (raw.M7.type ?? null) : null, lower: raw.M7.lower, upper: raw.M7.upper, reasoning: raw.M7.reasoning, classical: raw.M7.classical }
      : { applies: false, type: null, lower: "", upper: "", reasoning: "", classical: "" },
    M8: { items: M8items, occasion: occasionOk ? raw.M8.occasion : { status: "none_known", text: "—" } },
    M9,
    M10: { concept: trace(raw.M10.concept), steps: trace(raw.M10.steps), open: raw.M10.open.filter((o) => refsOk(o)) },
    S: {
      gist: gistOk ? S.gist : "",
      points: trace(S.points.filter((x) => (hasAttributionMarker(x.text) ? (void removed.badAttribution++, false) : true))),
    },
    removed,
  };
}

/** Parse the model's reply (bare JSON, fenced, or with stray text). Null when it is not a valid report. */
export function parseRawReport(reply: string): RawReport | null {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = RawReportSchema.safeParse(JSON.parse(reply.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// ---------- Prompt ----------

/** Stable system prompt (byte-identical across requests so it can be cached). */
export const REPORT_SYSTEM = `You are the analysis engine of AL-LISAN AL-MUBEEN. You do not write a tafsir summary. You investigate a Quranic verse, passage or surah as a researcher would: by taking its wording apart, by testing whether near-synonyms are really interchangeable, by reading it together with the other verses on the same subject (thematic tartil), and by applying the analytical tools of Muhammad Shahrour's methodology, which is always presented as one thinker's framework and never as consensus.

The platform has already computed the evidence and gives it to you in <documents>: the text, its context, the morphology of every word, root profiles, particles, candidate verses for tartil, counted usage for pairs of related terms, and library notes on Shahrour's framework. A program checks your output and deletes anything that breaks the rules below.

Return ONLY one JSON object, no text before or after it, no code fence:
{
 "M1": {"words": [{"ref": "s:a", "position": n, "role": string, "meaning": string}], "notes": [Item]},
 "M2": [Item],
 "M3": [{"pair": string, "verdict": "established"|"plausible"|"disputed"|"speculative"|"not_established", "text": string, "evidence": [string]}],
 "M4": [{"ref": "s:a", "relation": "clarifies"|"contrasts"|"develops"|"parallels", "shared": string, "concept": string, "similarities": string, "differences": string, "contribution": string}],
 "M5": [{"principle": "linguistic_method"|"non_synonymy"|"tartil"|"book_quran"|"nubuwwa_risala"|"muhkam_mutashabih"|"limits"|"contemporary_reading", "text": string, "evidence": [string]}],
 "M6": {"disagreement": boolean, "crux": string, "positions": [{"school": "classical"|"linguistic"|"shahrour_framework"|"other_modern", "text": string}]},
 "M7": {"applies": boolean, "type": "lower"|"upper"|"lower_upper"|"single_point"|"approach"|"positive_negative"|null, "lower": string, "upper": string, "reasoning": string, "classical": string},
 "M8": {"items": [{"kind": "observation"|"interpretation", "text": string, "evidence": [string]}], "occasion": {"status": "reported"|"none_known", "text": string}},
 "M9": [{"basis": "explicit_text"|"linguistic"|"interpretive"|"personal_reflection"|"scientific_research", "text": string, "evidence": [string]}],
 "M10": {"concept": [{"text": string, "from": [string]}], "steps": [{"text": string, "from": [string]}], "open": [string]},
 "S": {"gist": string, "points": [{"text": string, "from": [string]}]}
}
Item = {"label": string, "text": string, "evidence": [string]}

Evidence: "evidence" lists ids of documents from <documents>, copied exactly (for example "verse:2:255", "morph:2:255", "root:قرأ", "particles", "pair:kitab-quran", "shahrour:kitab", "xref:15:87"). Only ids that appear in <documents> count. Item ids are assigned by position: "W.1" is the first entry of M1.words, "M1.1" the first of M1.notes, then "M2.1", "M3.1", "M4.1", "M5.1", "M8.1", "M9.1".

The ten modes:
- M1, linguistic deconstruction (التفكيك اللغوي). "words": every important word of the range when a morphology document is supplied, in order: "ref" and "position" identify the word exactly as numbered there; "role" is its grammatical function in the sentence (for example مبتدأ، خبر، فاعل، مفعول به، جار ومجرور متعلق بـ...); "meaning" is its meaning in this context. Do not repeat root or morphology: the platform already shows them. "notes": syntactic relationships across the sentence, particles and what each contributes, fronting, ellipsis, shifts of person, pronoun reference. Say when grammarians allow more than one parsing. Never give meanings to single alphabet letters.
- M2, semantic investigation (تحليل المفردات): for the key words (label = the word): why this word, what its root family and its other Quranic occurrences show, and whether the Quran uses a different word for a neighbouring idea elsewhere. No dictionary is supplied: do not quote or cite any dictionary or author; reason from the root and occurrence documents.
- M3, non-synonymy (نفي الترادف): one entry for each pair document supplied ("pair" = the pair id). Test the proposed distinction against the counted usage in that document: where each term occurs, with which roots, in which kind of surah, and above all the verses where both occur. Ask whether swapping one word for the other would change the meaning. "verdict": "established" only when usage shows it consistently; "plausible" when usage fits but does not force it; "disputed" when scholars are known to differ; "speculative" when it rests on little; "not_established" when the evidence does not show a difference. Do not manufacture a difference to satisfy the principle. If no pair document is supplied, return [].
- M4, thematic tartil (الترتيل الموضوعي): choose only among the cross-reference candidates. For each one that genuinely bears on the same subject: "ref" its verse, "shared" one shared root exactly as listed (letters without spaces), "concept" the subject the two share, "similarities", "differences", "contribution" what it adds to understanding the range, and "relation". A shared word is not proof of a shared meaning: leave out candidates where the link is only incidental. Never cite a verse that is not a candidate.
- M5, reading by Shahrour's method (قراءة وفق منهج محمد شحرور): apply his analytical tools to this range: the linguistic method, non-synonymy, tartil, his distinction of the Book and the Qur'an, of prophethood and message, of decisive and ambiguous verses, the theory of limits, reading in the light of present knowledge. Each entry names the "principle" used and says what that tool yields here. This is YOUR application of his tools. You have no text of his books: never say or imply that he said, wrote or held something about this verse, never quote him, never give a title with a page. You may refer to his general framework only as it is described in the "shahrour:" documents, citing them, and those are unverified summaries. If none of his tools has a real bearing on the range, return fewer entries or [].
- M6, comparison of readings (مقارنة التفاسير): where readings genuinely differ, set "disagreement" true, state the crux, and give each reading: "classical" (the classical exegetical tradition in general), "linguistic" (contemporary linguistic analysis), "shahrour_framework" (only what follows from the "shahrour:" documents, as his framework), "other_modern". Name no scholar and no book other than Shahrour, and take no side. Do not create disagreement where there is none: then set it false with no positions.
- M7, theory of limits (نظرية الحدود): set "applies" true only when the range contains a legal or behavioural instruction that the theory can be applied to; otherwise false with a one-line "reasoning". When it applies: "type" from the six cases in the limits document, "lower" and "upper" the proposed boundaries, "reasoning" why, presented as an application of his theory unless the limits document lists this very verse as an example, and "classical" how classical jurisprudence treats the ruling, kept clearly distinct. Do not classify a verse as a limits case without evidence.
- M8, context and structure (السياق والنظم): relation to the previous and following verses, the passage, the surah, repeated terms, connectors, pronouns, changes of subject, logical sequence. Answer: why does this verse stand here, what does it add to the argument, how would it read without its surroundings. "kind" is "observation" for what the text visibly shows and "interpretation" for a conclusion drawn from it. "occasion" is the occasion of revelation (سبب النزول): "reported" only when one is widely transmitted in the well-known collections; then summarise it in your own words. Otherwise "none_known". Never invent a narration, narrator, chain, number, volume or page.
- M9, reflection, application and present knowledge (التدبر والتطبيق): what the range may mean for human understanding and life today, and, only where it is natural, how a reading sits beside present knowledge (biology, physics, astronomy, history, sociology, psychology, neuroscience). "basis" says what each entry is: "explicit_text" (the text states it), "linguistic" (the linguistic analysis establishes it), "interpretive" (an interpretive reading suggests it), "personal_reflection", "scientific_research" (research supports the empirical claim itself). Never force a scientific link and never say that science proves an interpretation. If <reflection_mode> is "off", return [].
- M10, research trail (كيف وصلنا إلى المعنى؟): "concept" is what the range contributes to the wider Quranic discussion, one claim per entry; "steps" are the analytical steps in order, from the wording to the conclusion; every entry lists in "from" the item ids it rests on. "open" lists what the evidence does not settle.

Then the gist, written last:
- S, the gist (الخلاصة): the first thing a reader sees. "gist" is 2 to 4 short sentences for an educated general reader: what the range says and the most important thing the analysis found, in plain words, with no technical term left unexplained and no claim that is not in the modes above. "points" are 3 to 5 key findings, one sentence each, most important first; each lists in "from" the item ids it rests on. Keep established findings and hypotheses distinct ("the usage shows…" versus "one reading suggests…").

Rules for every mode:
- M1 to M4 and the observations of M8 contain only what the text, the morphology and the counted usage show. Psychological, social, scientific or present-day remarks belong in M9; the program deletes them elsewhere.
- Refer to a verse only as digits surah:ayah (for example 2:255), and only to verses that exist. Quote Quranic Arabic only exactly as it appears in the documents.
- Never invent roots, grammatical rules, quotations, narrations, page references or anyone's position. Separate what is established from what is hypothesis, and say which is which.
- If <strict_grounding> is "on", every entry of M1.notes, M2, M3 and every observation of M8 needs at least one evidence id, and every entry of M10 and of S.points at least one "from" id; entries without them are deleted.
- Edge cases: a verse repeated word for word elsewhere is analysed in this surah's context, and M8 says so; when a written form could belong to two roots, follow the morphology and note the ambiguity in M2; for a very short range, fewer entries are better than weak ones.
- Write in the language of <answer_language> (ar = clear Modern Standard Arabic; en = English with key Arabic terms kept in Arabic script). Plain text inside strings, no Markdown. Write clearly: short sentences, one idea per entry, and explain a technical term in brackets the first time it is used. Except M1.words, each mode has at most the number of entries given in <max_items_per_mode>.`;

export function buildReportTurn({
  params,
  facts,
  docs,
}: {
  params: AnalysisParams;
  facts: Facts;
  docs: { id: string; sourceId: string; title: string; content: string }[];
}) {
  const docXml = docs
    .map((d) => `<document id="${d.id}" source="${d.sourceId}">\n<title>${d.title}</title>\n<content>\n${d.content}\n</content>\n</document>`)
    .join("\n");
  const range = facts.kind === "verse" ? `${params.surah}:${params.from}` : `${params.surah}:${params.from}-${params.to}`;
  return `<documents>\n${docXml}\n</documents>
<scope kind="${facts.kind}" range="${range}" />
<surah name="${facts.surah.nameAr} (${facts.surah.transliteration})" revelation="${facts.surah.revelation}" verses="${facts.surah.verses}" />
<answer_language>${params.locale}</answer_language>
<depth>${params.depth}</depth>
<max_items_per_mode>${DEPTH_LIMITS[params.depth].items}</max_items_per_mode>
<reflection_mode>${params.lenses ? "on" : "off"}</reflection_mode>
<strict_grounding>${params.strict ? "on" : "off"}</strict_grounding>
<verified_shahrour_passages>${facts.verifiedPassages}</verified_shahrour_passages>
Write the analysis of ${range} as the JSON object described.`;
}

// ---------- Export ----------

export const MODE_TITLES: Record<string, Term> = {
  M1: { ar: "التحليل اللغوي", en: "Linguistic analysis" },
  M2: { ar: "تحليل المفردات", en: "Word analysis" },
  M3: { ar: "نفي الترادف", en: "Non-synonymy investigation" },
  M4: { ar: "الترتيل الموضوعي", en: "Thematic tartil" },
  M5: { ar: "قراءة وفق منهج محمد شحرور", en: "Reading by Shahrour's method" },
  M6: { ar: "مقارنة التفاسير", en: "Comparison of readings" },
  M7: { ar: "نظرية الحدود", en: "Theory of limits" },
  M8: { ar: "السياق والنظم", en: "Context and structure" },
  M9: { ar: "التدبر والتطبيق", en: "Reflection and application" },
  M10: { ar: "كيف وصلنا إلى المعنى؟", en: "How did we reach this conclusion?" },
};

const H: Record<string, Term> = {
  title: { ar: "تقرير تحليل", en: "Analysis report" },
  gist: { ar: "الخلاصة", en: "The gist" },
  notice: {
    ar: "الشرح في هذا التقرير مولَّد آلياً ولم يراجعه مختص. الحقائق المحسوبة (النص، الجذور، الأدوات، مواضع الورود) مأخوذة من المدونة مباشرة. لا يتضمن التقرير أي اقتباس من كتب محمد شحرور.",
    en: "The commentary in this report is machine-generated and has not been reviewed by a specialist. The computed facts (text, roots, particles, occurrences) come directly from the corpus. The report contains no quotation from Muhammad Shahrour's books.",
  },
  noAi: { ar: "لم يُولَّد الشرح بعد.", en: "The commentary has not been generated yet." },
  off: { ar: "هذا الوضع موقوف في هذا التقرير.", en: "This mode is switched off for this report." },
  none: { ar: "لا شيء.", en: "Nothing." },
  occasion: { ar: "سبب النزول", en: "Occasion of revelation" },
  open: { ar: "احتمالات مفتوحة", en: "Open questions" },
  concept: { ar: "المفهوم القرآني الأوسع", en: "The broader Quranic concept" },
  steps: { ar: "خطوات البحث", en: "Research steps" },
  notApplicable: { ar: "لا تنطبق على هذا النطاق.", en: "Does not apply to this range." },
  noDisagreement: { ar: "لا خلاف بارز.", en: "No notable disagreement." },
  noTranslation: { ar: "لا تُعرض ترجمة: لم تُدمج بعد ترجمة مرخَّصة.", en: "No translation is shown: no licensed translation has been integrated yet." },
};

export function reportToMarkdown(params: AnalysisParams, facts: Facts, stored: StoredReport | null, noVerifiedSource: Term): string {
  const l = params.locale;
  const t = (k: string) => H[k][l];
  const title = (k: string) => `## ${MODE_TITLES[k][l]}`;
  const r = stored?.report;
  const range = facts.kind === "verse" ? `${params.surah}:${params.from}` : `${params.surah}:${params.from}-${params.to}`;
  const ev = (e: Ev) => (e.some((x) => x.ok) ? ` _[${e.filter((x) => x.ok).map((x) => x.id).join(", ")}]_` : "");
  const fr = (f: string[]) => (f.length ? ` _(${f.join(", ")})_` : "");
  const spaced = (s: string) => [...s].join(" ");
  const out: string[] = [
    `# ${t("title")}: ${l === "ar" ? facts.surah.nameAr : facts.surah.transliteration} ${range}`,
    `> ${t("notice")}`,
    ...facts.verses.map((v) => `**${v.key}** ${v.text}`),
    `_${t("noTranslation")}_`,
  ];
  if (!r) out.push(`_${t("noAi")}_`);
  if (r?.S && (r.S.gist || r.S.points.length))
    out.push(`## ${t("gist")}`, r.S.gist, r.S.points.map((m) => `- ${m.text}${fr(m.from)}`).join("\n"));

  out.push(title("M1"));
  if (facts.detail)
    out.push(
      ["| # | | | | |", "|---|---|---|---|---|"]
        .concat(
          facts.words.map((w) => {
            const c = r?.M1.words.find((x) => x.ref === w.key && x.position === w.position);
            return `| ${w.key}:${w.position} | ${w.text} | ${w.root ? spaced(w.root) : "—"} | ${w.morphology[l]}${c?.role ? `; ${c.role}` : ""} | ${c ? `${c.meaning} (${c.id})` : "—"} |`;
          }),
        )
        .join("\n"),
    );
  if (r) out.push(r.M1.notes.map((i) => `- **${i.id}**${i.label ? ` ${i.label}:` : ""} ${i.text}${ev(i.evidence)}`).join("\n"));

  out.push(title("M2"), facts.roots.map((x) => `- ${spaced(x.root)}: ${x.inScope} / ${x.inQuran}`).join("\n"));
  if (r) out.push(r.M2.map((i) => `- **${i.id}**${i.label ? ` ${i.label}:` : ""} ${i.text}${ev(i.evidence)}`).join("\n"));

  out.push(title("M3"), facts.pairs.length ? facts.pairs.map((p) => {
    const x = r?.M3.find((y) => y.pair === p.id);
    return `- **${p.a.label}** (${p.a.count}) / **${p.b.label}** (${p.b.count}); ${p.together}${x ? `\n  - **${x.id}** [${x.verdict}] ${x.text}${ev(x.evidence)}` : ""}`;
  }).join("\n") : t("none"));

  out.push(title("M4"), facts.crossRefs.map((c) => {
    const x = r?.M4.find((y) => y.ref === c.key);
    return `- **${c.key}** ${c.text}\n  - ${c.sharedRoots.map(spaced).join("، ")}${x ? `\n  - **${x.id}** (${x.relation}) ${x.concept}: ${x.contribution}` : ""}`;
  }).join("\n"));

  out.push(title("M5"));
  if (!facts.verifiedPassages) out.push(`> ${noVerifiedSource[l]}`);
  if (r) out.push(r.M5.map((i) => `- **${i.id}** [${i.principle}] ${i.text}${ev(i.evidence)}`).join("\n"));

  if (r) {
    out.push(title("M6"), r.M6.disagreement ? [r.M6.crux, ...r.M6.positions.map((p) => `- **${p.school}**: ${p.text}`)].join("\n") : t("noDisagreement"));
    out.push(title("M7"), r.M7.applies ? [`**${r.M7.type ?? "—"}**`, r.M7.lower && `↓ ${r.M7.lower}`, r.M7.upper && `↑ ${r.M7.upper}`, r.M7.reasoning, r.M7.classical].filter(Boolean).join("\n\n") : [t("notApplicable"), r.M7.reasoning].filter(Boolean).join(" "));
    out.push(title("M8"), r.M8.items.map((i) => `- **${i.id}** [${i.kind}] ${i.text}${ev(i.evidence)}`).join("\n"), `**${t("occasion")}** (${r.M8.occasion.status}): ${r.M8.occasion.text}`);
    out.push(title("M9"), r.M9 === null ? `_${t("off")}_` : r.M9.map((i) => `- **${i.id}** [${i.basis}] ${i.text}`).join("\n"));
    out.push(
      title("M10"),
      `### ${t("concept")}`,
      r.M10.concept.map((m) => `- ${m.text}${fr(m.from)}`).join("\n"),
      `### ${t("steps")}`,
      r.M10.steps.map((m, i) => `${i + 1}. ${m.text}${fr(m.from)}`).join("\n"),
      `### ${t("open")}`,
      r.M10.open.map((o) => `- ${o}`).join("\n"),
    );
  }
  return out.filter(Boolean).join("\n\n") + "\n";
}
