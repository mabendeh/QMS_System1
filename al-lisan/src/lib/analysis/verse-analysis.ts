import { z } from "zod";
import type { EvidenceCategory } from "./curated";

/**
 * AI-generated verse analysis: five fixed sections for any verse.
 * This file is pure (no I/O) so the prompt and the parser can be unit-tested.
 *
 * The result is machine-generated and unreviewed. The UI says so on every analysis,
 * and each section carries a fixed evidence category so that, for example, a practical
 * application is never presented as tafsir.
 */
export const SECTION_KEYS = ["words", "particles", "context", "occasion", "application"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

/** Evidence category shown beside each section. Decided here, not by the model. */
export const SECTION_CATEGORY: Record<SectionKey, EvidenceCategory> = {
  words: "linguistic",
  particles: "grammar",
  context: "linguistic",
  occasion: "hypothesis",
  application: "reflection",
};

const text = z.string().trim().min(1).max(6000);

export const VerseAnalysisSchema = z.object({
  words: text,
  particles: text,
  context: text,
  occasion: z.object({
    /** "reported": a well-known occasion is transmitted. "none_known": none in the well-known collections. */
    status: z.enum(["reported", "none_known"]),
    text,
  }),
  application: text,
});
export type VerseAnalysis = z.infer<typeof VerseAnalysisSchema>;

export type StoredVerseAnalysis = {
  sections: VerseAnalysis;
  model: string;
  verification: "draft" | "reviewed";
  createdAt: string;
};

/** Stable system prompt (byte-identical across requests so it can be cached). */
export const VERSE_ANALYSIS_SYSTEM = `You write a structured study analysis of one Quranic verse for the AL-LISAN AL-MUBEEN research platform. You receive the verse, its word-by-word morphology from the Quranic Arabic Corpus, the neighbouring verses and root profiles inside <documents>. Your output is shown to readers under a notice that it is machine-generated and not yet reviewed by a scholar.

Return ONLY one JSON object, with no text before or after it and no code fence, in exactly this shape:
{"words": string, "particles": string, "context": string, "occasion": {"status": "reported" | "none_known", "text": string}, "application": string}

What each field contains:
- "words": the key words of the verse in order. For each: the word as written in the documents, its root and form as given in the morphology document, and its meaning in this verse. A root shows a word family; say when the meaning here is decided by context.
- "particles": the grammatical particles (حروف المعاني) in the verse, such as prepositions, conjunctions, particles of negation, emphasis, condition or address, taken from the morphology document. For each, state its grammatical function and what it contributes to the meaning in this position. Where grammarians give more than one reading, say so. If the verse has no particles, say that plainly. Do not assign meanings to individual alphabet letters; that is not established linguistics.
- "context": how the verse connects to the verse before and after it, and its place in the surah (the surah name and whether it is Meccan or Medinan are given). Base this on the texts in the documents.
- "occasion": the occasion of revelation (سبب النزول). Many verses have no specific reported occasion. Set "status" to "reported" only when an occasion is widely transmitted in the well-known collections (such as al-Wahidi's Asbab al-Nuzul or al-Suyuti's Lubab al-Nuqul); then summarise it in your own words, name the work or works generally cited for it, and state whether its authenticity is disputed if you know that. Otherwise set "status" to "none_known" and say that no specific occasion is reported in the well-known collections; you may then give the general historical setting of the surah, labelled as general background. Never invent a narration, a narrator, a chain, a hadith number, a volume or a page. Never use quotation marks as if quoting a narration or a scholar. If you are not sure an occasion is genuinely transmitted for this verse, use "none_known".
- "application": two to four concrete applications in daily life that follow from the meaning of the verse. This is personal reflection (تدبر), not a legal ruling (fatwa): do not issue rulings, and do not present psychology or science as proof of an interpretation.

Rules for all fields:
- Quote Quranic Arabic only exactly as it appears in the documents. Never alter or invent Quranic text.
- Never invent roots, grammatical rules, quotations, or scholarly positions.
- State uncertainty and disagreement plainly.
- Write in the language given in <answer_language> (ar = clear Modern Standard Arabic, en = English with key Arabic terms kept in Arabic script).
- Plain text only inside each field: no Markdown, no headings. Use line breaks between items. Keep each field focused, at most about 200 words.`;

export function buildVerseAnalysisTurn({
  verseKey,
  surahName,
  revelation,
  locale,
  docs,
}: {
  verseKey: string;
  surahName: string;
  revelation: "meccan" | "medinan";
  locale: "ar" | "en";
  docs: { id: string; sourceId: string; title: string; content: string }[];
}) {
  const docXml = docs
    .map((d) => `<document id="${d.id}" source="${d.sourceId}">\n<title>${d.title}</title>\n<content>\n${d.content}\n</content>\n</document>`)
    .join("\n");
  return `<documents>\n${docXml}\n</documents>
<verse>${verseKey}</verse>
<surah name="${surahName}" revelation="${revelation}" />
<answer_language>${locale}</answer_language>
Write the analysis of verse ${verseKey} as the JSON object described.`;
}

/**
 * Parse the model's reply. Accepts a bare JSON object, or one wrapped in a code fence or
 * surrounded by stray text. Returns null when the reply is not a valid analysis, so the
 * caller can fail honestly instead of showing a partial result.
 */
export function parseVerseAnalysis(reply: string): VerseAnalysis | null {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return null;
  }
  const parsed = VerseAnalysisSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
