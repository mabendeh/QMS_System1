import { z } from "zod";

/**
 * Multi-layer analysis report for a verse, a passage or a whole surah.
 *
 * Two kinds of content, never mixed:
 *  - FACTS: computed from the corpus on the server (text, context, roots, particles,
 *    cross-reference candidates). No model is involved; they are always shown.
 *  - COMMENTARY: written by the model in seven layers, then checked by `validateReport`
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
  /** Layer 5 (contemporary readings) on or off. */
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
  `${p.surah}:${p.from}-${p.to}|w${p.window}|${p.depth}|c${p.lenses ? 1 : 0}|s${p.strict ? 1 : 0}|${p.locale}`;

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
  words: { key: string; position: number; text: string; root: string | null; lemma: string | null; pos: Term; pattern: string | null }[];
  /** True when the range is small enough for the word-by-word table. */
  detail: boolean;
  roots: { root: string; inScope: number; inQuran: number }[];
  particles: { form: string; label: Term; lemma: string | null; count: number; at: { key: string; position: number }[] }[];
  /** Verses outside the range that share roots with it: the only verses layer 4 may cite. */
  crossRefs: { key: string; surah: number; ayah: number; text: string; sharedRoots: string[]; positions: Record<string, number> }[];
  /** Verses of the range that occur word for word elsewhere. */
  refrains: { key: string; count: number }[];
};

// ---------- Commentary (model output) ----------

const text = z.string().trim().min(1).max(4000);
const evidence = z.array(z.string().trim().min(1).max(80)).max(12).default([]);
const item = z.object({ label: z.string().trim().max(120).optional(), text, evidence });

export const RELATIONS = ["clarifies", "contrasts", "develops"] as const;
export const LENSES = ["non_synonymy", "psychological", "social", "sunan"] as const;
export const CONFIDENCE = ["explicit_text", "induction", "contemporary_reading"] as const;
export const SCHOOLS = ["linguistic", "rhetorical", "transmitted", "objectives"] as const;
export const BENEFITS = ["linguistic", "educational", "social", "methodological"] as const;

export const RawReportSchema = z.object({
  L1: z.object({
    items: z.array(item).max(12).default([]),
    occasion: z.object({ status: z.enum(["reported", "none_known"]), text }),
  }),
  L2: z.array(item).max(40).default([]),
  L3: z.array(item).max(40).default([]),
  L4: z.array(z.object({ ref: z.string().regex(/^\d{1,3}:\d{1,3}$/), relation: z.enum(RELATIONS), shared: z.string().trim().min(1).max(12), text })).max(30).default([]),
  L5: z.array(z.object({ lens: z.enum(LENSES), confidence: z.enum(CONFIDENCE), text, evidence })).max(20).default([]),
  L6: z.object({
    disagreement: z.boolean(),
    crux: z.string().trim().max(2000).default(""),
    positions: z.array(z.object({ school: z.enum(SCHOOLS), text })).max(8).default([]),
  }),
  L7: z.object({
    meaning: z.array(z.object({ text, from: z.array(z.string().max(12)).max(12).default([]) })).max(12).default([]),
    benefits: z.array(z.object({ kind: z.enum(BENEFITS), text, from: z.array(z.string().max(12)).max(12).default([]) })).max(16).default([]),
    open: z.array(text).max(10).default([]),
  }),
});
export type RawReport = z.infer<typeof RawReportSchema>;

type Checked = { id: string; label?: string; text: string; evidence: { id: string; ok: boolean }[] };
type Traced = { text: string; from: string[] };

/** The report as shown: every item has a stable id, checked evidence and checked references. */
export type Report = {
  L1: { items: Checked[]; occasion: { status: "reported" | "none_known"; text: string } };
  L2: Checked[];
  L3: Checked[];
  L4: { id: string; ref: string; relation: (typeof RELATIONS)[number]; shared: string; position: number; text: string }[];
  /** null when the contemporary layer was switched off. */
  L5: (Checked & { lens: (typeof LENSES)[number]; confidence: (typeof CONFIDENCE)[number] })[] | null;
  L6: { disagreement: boolean; crux: string; positions: { school: (typeof SCHOOLS)[number]; text: string }[] };
  L7: { meaning: Traced[]; benefits: (Traced & { kind: (typeof BENEFITS)[number] })[]; open: string[] };
  /** What the checks removed, so the reader can see the report was filtered. */
  removed: { ungrounded: number; layerLeak: number; badReference: number; badCrossRef: number; untraceable: number };
};

export type StoredReport = { report: Report; model: string; verification: "draft" | "reviewed"; createdAt: string };

/**
 * Markers of a contemporary / psychological / social reading. An item of layers 1-4
 * (text, lexicon, grammar, cross-references) that contains one is removed: such claims
 * belong to layer 5 only. This is a wording check, deliberately strict. (No \b here:
 * JavaScript word boundaries do not apply to Arabic letters.)
 */
export const LENS_MARKERS =
  /علم النفس|نفسي[ةاً]|النفسي|(?:أثر|بعد|بعداً|جانب|معنى|تحليل) نفسي|سيكولوج|سلوكي|اجتماعي|علم الاجتماع|سنن كوني|السنن الكونية|معاصر|العصر الحديث|العلم الحديث|علم الأعصاب|psycholog|sociolog|neuroscien|behaviou?ral|contemporary|modern science|modern reader|today's world/i;

export const hasLensMarker = (s: string) => LENS_MARKERS.test(s);

/** Verse references written as digits (s:a) inside free text. */
export function referencesIn(s: string): string[] {
  return [...s.matchAll(/(?<![\d:])(\d{1,3}):(\d{1,3})(?![\d:])/g)].map((m) => `${Number(m[1])}:${Number(m[2])}`);
}

export const isRealVerse = (ref: string, verseCounts: number[]) => {
  const [s, a] = ref.split(":").map(Number);
  return Number.isInteger(s) && s >= 1 && s <= verseCounts.length && a >= 1 && a <= verseCounts[s - 1];
};

/**
 * Check the model's reply against the facts and return what may be shown.
 *  1. References: a cross-reference must be one of the supplied candidates and share the
 *     stated root with it; any s:a written in free text must be a real verse.
 *  2. Layer separation: no contemporary-reading wording in layers 1-4.
 *  3. Traceability: every sentence of the synthesis names the items it rests on.
 *  4. Grounding: evidence ids are checked against the supplied documents; in strict mode an
 *     item of layers 1-3 without any verified evidence is removed.
 */
export function validateReport(
  raw: RawReport,
  ctx: { docIds: Set<string>; crossRefs: Facts["crossRefs"]; verseCounts: number[]; lenses: boolean; strict: boolean },
): Report {
  const removed = { ungrounded: 0, layerLeak: 0, badReference: 0, badCrossRef: 0, untraceable: 0 };
  const refsOk = (s: string) => referencesIn(s).every((r) => isRealVerse(r, ctx.verseCounts));
  const check = (ev: string[]) => [...new Set(ev)].map((id) => ({ id, ok: ctx.docIds.has(id) }));

  const layer = <T extends { label?: string; text: string; evidence: string[] }>(prefix: string, items: T[], separated: boolean) => {
    const out: (Omit<T, "evidence"> & { id: string; evidence: { id: string; ok: boolean }[] })[] = [];
    items.forEach((it, i) => {
      const checked = check(it.evidence);
      if (!refsOk(it.text) || !refsOk(it.label ?? "")) return void removed.badReference++;
      if (separated && (hasLensMarker(it.text) || hasLensMarker(it.label ?? ""))) return void removed.layerLeak++;
      if (ctx.strict && separated && !checked.some((e) => e.ok)) return void removed.ungrounded++;
      out.push({ ...it, id: `${prefix}.${i + 1}`, evidence: checked });
    });
    return out;
  };

  const L1items = layer("L1", raw.L1.items, true);
  const L2 = layer("L2", raw.L2, true);
  const L3 = layer("L3", raw.L3, true);

  const candidates = new Map(ctx.crossRefs.map((c) => [c.key, c]));
  const L4: Report["L4"] = [];
  const seen = new Set<string>();
  raw.L4.forEach((x, i) => {
    const c = candidates.get(x.ref);
    const shared = x.shared.replace(/\s+/g, "");
    if (!c || !c.sharedRoots.includes(shared) || seen.has(x.ref)) return void removed.badCrossRef++;
    if (!refsOk(x.text)) return void removed.badReference++;
    if (hasLensMarker(x.text)) return void removed.layerLeak++;
    seen.add(x.ref);
    L4.push({ id: `L4.${i + 1}`, ref: x.ref, relation: x.relation, shared, position: c.positions[shared] ?? 1, text: x.text });
  });

  const L5 = ctx.lenses ? layer("L5", raw.L5, false) : null;

  const occasionOk = refsOk(raw.L1.occasion.text) && !hasLensMarker(raw.L1.occasion.text);
  if (!occasionOk) removed.badReference++;

  const L6positions = raw.L6.positions.filter((p) => refsOk(p.text) || void removed.badReference++);

  const ids = new Set([...L1items, ...L2, ...L3, ...L4, ...(L5 ?? [])].map((x) => x.id));
  const trace = <T extends { text: string; from: string[] }>(rows: T[]) => {
    const out: T[] = [];
    for (const r of rows) {
      if (!refsOk(r.text)) {
        removed.badReference++;
        continue;
      }
      const from = [...new Set(r.from)].filter((id) => ids.has(id));
      if (ctx.strict && !from.length) {
        removed.untraceable++;
        continue;
      }
      out.push({ ...r, from });
    }
    return out;
  };

  return {
    L1: {
      items: L1items,
      occasion: occasionOk ? raw.L1.occasion : { status: "none_known", text: "—" },
    },
    L2,
    L3,
    L4,
    L5,
    L6: { disagreement: raw.L6.disagreement, crux: refsOk(raw.L6.crux) ? raw.L6.crux : "", positions: L6positions },
    L7: { meaning: trace(raw.L7.meaning), benefits: trace(raw.L7.benefits), open: raw.L7.open.filter((o) => refsOk(o)) },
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
export const REPORT_SYSTEM = `You write the commentary of a multi-layer study report on a Quranic verse, passage or surah for the AL-LISAN AL-MUBEEN research platform. The platform has already computed the facts (text, context, morphology, roots, particles, cross-reference candidates) and gives them to you in <documents>. You add analysis in seven layers. A program checks your output and deletes anything that breaks the rules below, so follow them exactly.

Return ONLY one JSON object, no text before or after it, no code fence:
{
 "L1": {"items": [Item], "occasion": {"status": "reported"|"none_known", "text": string}},
 "L2": [Item],
 "L3": [Item],
 "L4": [{"ref": "s:a", "relation": "clarifies"|"contrasts"|"develops", "shared": string, "text": string}],
 "L5": [{"lens": "non_synonymy"|"psychological"|"social"|"sunan", "confidence": "explicit_text"|"induction"|"contemporary_reading", "text": string, "evidence": [string]}],
 "L6": {"disagreement": boolean, "crux": string, "positions": [{"school": "linguistic"|"rhetorical"|"transmitted"|"objectives", "text": string}]},
 "L7": {"meaning": [{"text": string, "from": [string]}], "benefits": [{"kind": "linguistic"|"educational"|"social"|"methodological", "text": string, "from": [string]}], "open": [string]}
}
Item = {"label": string, "text": string, "evidence": [string]}

Evidence: "evidence" lists ids of documents from <documents> that support the item, copied exactly (for example "verse:2:255", "morph:2:255", "root:قرأ", "particles", "patterns:55:13"). Only ids that appear in <documents> count. Item ids are assigned by position: the first item of L2 is "L2.1", the second "L2.2", and likewise "L1.1" for L1.items, "L3.1", "L4.1", "L5.1".

The layers:
- L1, text and context: how the range connects to what precedes and follows it, the structure of the passage, and its place in the surah (name and Meccan/Medinan are given). "occasion" is the occasion of revelation (سبب النزول): "reported" only when one is widely transmitted in the well-known collections; then summarise it in your own words and name the work generally cited. Otherwise "none_known", saying so plainly; you may add the general setting of the surah, labelled as general background. Never invent a narration, narrator, chain, number, volume or page, and never use quotation marks as if quoting a narration. If unsure, use "none_known".
- L2, roots and lexicon: for the key words (label = the word as written in the documents): root and pattern as given in the morphology, the semantic field of the root moving from the concrete sense to the abstract one, and the meaning in this context. Where two near-synonyms occur, state the difference the wording suggests instead of assuming they mean the same. No dictionary is supplied: do not quote or cite any dictionary or author; give lexical background in your own words and cite the root or morphology document.
- L3, particles and grammar: the particles (حروف المعاني: prepositions, conjunctions, interrogation, condition, negation, emphasis) from the particles document and what each contributes here; then fronting and delay, ellipsis, shift of person (التفات), and pronoun reference where present. Say when grammarians allow more than one reading. Do not give meanings to individual alphabet letters.
- L4, cross-references: choose only among the documents marked as cross-reference candidates. "ref" is the candidate's verse, "shared" is one shared root exactly as listed for that candidate (letters without spaces), "relation" is "clarifies" (the other verse clarifies or restricts the word), "contrasts" (opposition or pairing of concepts) or "develops" (the word works differently in another narrative or legal context). Sharing a root does not prove shared meaning: skip candidates where the link is only incidental. Never cite a verse that is not a candidate.
- L5, contemporary and sunan readings: kept strictly apart. Fine semantic distinctions (non-synonymy as a hypothesis), psychological and behavioural dimensions, social dimensions, and links to recurring patterns in nature and society (سنن) and present-day life. Each item is a reading (اجتهاد), not a ruling, and claims no consensus. "confidence": "explicit_text" when it follows directly from the wording, "induction" when gathered from several verses, "contemporary_reading" when it is a modern interpretation. Do not name any contemporary author. If <contemporary_layer> is "off", return "L5": [].
- L6, weighing the approaches: where interpreters genuinely differ, set "disagreement" true, state the crux (مناط الخلاف) and how each approach reads it: linguistic, rhetorical (بياني), transmitted (أثري) and objectives-based (مقاصدي). Describe approaches, not people: name no scholar and no book, and take no side. If there is no notable disagreement, set it false and leave "positions" empty.
- L7, synthesis: "meaning" is the direct meaning in context, one claim per entry; "benefits" are what can be learned, by kind; every entry lists in "from" the item ids it rests on (for example ["L2.1","L4.2"]), and an entry resting on L5 must include that L5 id. "open" lists what the text does not settle.

Rules for every layer:
- Layers L1 to L4 contain only what the text, the morphology and the cross-references show. Psychological, social, scientific or present-day observations go in L5 and nowhere else; the program deletes them from L1 to L4.
- Refer to a verse only as digits surah:ayah (for example 2:255), and only to verses that exist. Quote Quranic Arabic only exactly as it appears in the documents.
- Never invent roots, grammatical rules, quotations, narrations or scholarly positions. State uncertainty plainly.
- If <strict_grounding> is "on", every item of L1 to L3 must have at least one evidence id and every L7 entry at least one "from" id; items without them are deleted.
- Edge cases: when a verse of the range is repeated word for word elsewhere (see the patterns documents), say so in L1 and analyse it in this surah's context; when a written form could belong to two different roots, follow the root given in the morphology and note the ambiguity in L2; for a very short range, do not pad: fewer items are better than weak ones.
- Write in the language of <answer_language> (ar = clear Modern Standard Arabic; en = English with key Arabic terms kept in Arabic script). Plain text inside strings, no Markdown. Each layer has at most the number of items given in <max_items_per_layer>.`;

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
<max_items_per_layer>${DEPTH_LIMITS[params.depth].items}</max_items_per_layer>
<contemporary_layer>${params.lenses ? "on" : "off"}</contemporary_layer>
<strict_grounding>${params.strict ? "on" : "off"}</strict_grounding>
Write the report for ${range} as the JSON object described.`;
}

// ---------- Export ----------

const H: Record<string, Term> = {
  title: { ar: "تقرير تحليل", en: "Analysis report" },
  notice: {
    ar: "الشرح في هذا التقرير مولَّد آلياً ولم يراجعه مختص. الحقائق المحسوبة (النص، الجذور، الأدوات، التقاطعات المرشحة) مأخوذة من المدونة مباشرة.",
    en: "The commentary in this report is machine-generated and has not been reviewed by a specialist. The computed facts (text, roots, particles, candidate cross-references) come directly from the corpus.",
  },
  L1: { ar: "الطبقة ١: النص والسياق", en: "Layer 1: Text and context" },
  L2: { ar: "الطبقة ٢: الجذور والمعجم", en: "Layer 2: Roots and lexicon" },
  L3: { ar: "الطبقة ٣: الحروف والأدوات والنحو", en: "Layer 3: Particles and grammar" },
  L4: { ar: "الطبقة ٤: التقاطع القرآني", en: "Layer 4: Cross-references" },
  L5: { ar: "الطبقة ٥: قراءات معاصرة وسننية (اجتهاد، منفصلة عن المعطى النصي)", en: "Layer 5: Contemporary and sunan readings (interpretation, kept apart from the textual data)" },
  L6: { ar: "الطبقة ٦: الموازنة بين الاتجاهات", en: "Layer 6: Weighing the approaches" },
  L7: { ar: "الطبقة ٧: الخلاصة", en: "Layer 7: Synthesis" },
  occasion: { ar: "سبب النزول", en: "Occasion of revelation" },
  open: { ar: "احتمالات مفتوحة", en: "Open questions" },
  benefits: { ar: "الفوائد", en: "Benefits" },
  noAi: { ar: "لم يُولَّد الشرح بعد.", en: "The commentary has not been generated yet." },
  off: { ar: "هذه الطبقة موقوفة في هذا التقرير.", en: "This layer is switched off for this report." },
  noDisagreement: { ar: "لا خلاف بارز.", en: "No notable disagreement." },
};

export function reportToMarkdown(params: AnalysisParams, facts: Facts, stored: StoredReport | null): string {
  const l = params.locale;
  const t = (k: string) => H[k][l];
  const r = stored?.report;
  const range = facts.kind === "verse" ? `${params.surah}:${params.from}` : `${params.surah}:${params.from}-${params.to}`;
  const ev = (e: { id: string; ok: boolean }[]) => (e.some((x) => x.ok) ? ` _[${e.filter((x) => x.ok).map((x) => x.id).join(", ")}]_` : "");
  const items = (rows: Checked[] | undefined) => (rows?.length ? rows.map((i) => `- **${i.id}**${i.label ? ` ${i.label}:` : ""} ${i.text}${ev(i.evidence)}`).join("\n") : "");
  const out: string[] = [
    `# ${t("title")}: ${l === "ar" ? facts.surah.nameAr : facts.surah.transliteration} ${range}`,
    `> ${t("notice")}`,
    `## ${t("L1")}`,
    ...facts.verses.map((v) => `**${v.key}** ${v.text}`),
  ];
  if (!r) out.push(`_${t("noAi")}_`);
  else {
    out.push(items(r.L1.items), `**${t("occasion")}** (${r.L1.occasion.status}): ${r.L1.occasion.text}`);
  }
  out.push(`## ${t("L2")}`, facts.roots.map((x) => `- ${[...x.root].join(" ")}: ${x.inScope} / ${x.inQuran}`).join("\n"), items(r?.L2));
  out.push(`## ${t("L3")}`, facts.particles.map((p) => `- ${p.form} (${p.label[l]}) ×${p.count}`).join("\n"), items(r?.L3));
  out.push(
    `## ${t("L4")}`,
    facts.crossRefs
      .map((c) => {
        const x = r?.L4.find((y) => y.ref === c.key);
        return `- **${c.key}** ${c.text}\n  - ${c.sharedRoots.map((s) => [...s].join(" ")).join("، ")}${x ? `\n  - **${x.id}** (${x.relation}) ${x.text}` : ""}`;
      })
      .join("\n"),
  );
  if (r) {
    out.push(`## ${t("L5")}`, r.L5 === null ? `_${t("off")}_` : r.L5.map((i) => `- **${i.id}** [${i.lens} · ${i.confidence}] ${i.text}`).join("\n"));
    out.push(
      `## ${t("L6")}`,
      r.L6.disagreement ? [r.L6.crux, ...r.L6.positions.map((p) => `- **${p.school}**: ${p.text}`)].join("\n") : t("noDisagreement"),
    );
    out.push(
      `## ${t("L7")}`,
      r.L7.meaning.map((m) => `- ${m.text}${m.from.length ? ` _(${m.from.join(", ")})_` : ""}`).join("\n"),
      `### ${t("benefits")}`,
      r.L7.benefits.map((b) => `- [${b.kind}] ${b.text}${b.from.length ? ` _(${b.from.join(", ")})_` : ""}`).join("\n"),
      `### ${t("open")}`,
      r.L7.open.map((o) => `- ${o}`).join("\n"),
    );
  }
  return out.filter(Boolean).join("\n\n") + "\n";
}
