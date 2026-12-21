import "server-only";
import { getCurated } from "@/lib/analysis/curated";
import { getAdjacentKeys, getRoot, getRootIndex, getVerse, resolveLocations, search } from "@/lib/quran/data";
import { normalizeArabic } from "@/lib/quran/arabic";
import { describeSegment, spacedRoot } from "@/lib/quran/morphology";
import { getVersePatterns } from "@/lib/quran/patterns";
import { getSource } from "@/lib/sources/registry";

/**
 * Retrieval for the Reflection Companion (RAG). Every document carries a stable id and a
 * source id so the model can cite it as [[id]] and the server can verify each citation.
 *
 * Current retriever: deterministic lexical retrieval over the verified Quran corpus and the
 * curated analysis layer (verse references, Arabic words/roots in the question, the verse in
 * focus and its neighbours). Embedding-based retrieval over tafsir/books plugs in here once
 * those sources are licensed and ingested (see README → "RAG roadmap").
 */
export type RetrievedDoc = { id: string; sourceId: string; title: string; content: string };

const MAX_DOCS = 40;

async function verseDocs(surah: number, ayah: number, withMorphology: boolean): Promise<RetrievedDoc[]> {
  const v = await getVerse(surah, ayah);
  if (!v) return [];
  const docs: RetrievedDoc[] = [
    { id: `verse:${v.key}`, sourceId: "tanzil-uthmani", title: `Quran ${v.key} (Tanzil Uthmani text)`, content: v.text },
  ];
  if (withMorphology) {
    const lines = v.words.map((w, i) => {
      const seg = w.segments.map((s) => `${s.form} (${describeSegment(s, "en")})`).join(" + ");
      return `${i + 1}. ${w.text} | root: ${w.root ? spacedRoot(w.root) : "none"} | lemma: ${w.lemma ?? "-"} | ${seg}${
        w.stem.verbForm ? ` | verb form ${w.stem.verbForm.roman} (${w.stem.verbForm.pattern})` : ""
      }`;
    });
    docs.push({
      id: `morph:${v.key}`,
      sourceId: "qac-morphology-0.4",
      title: `Morphology of ${v.key} (Quranic Arabic Corpus)`,
      content: lines.join("\n"),
    });
  }
  const curated = getCurated(v.key);
  if (curated) {
    const claims = [
      ...curated.context.map((c, i) => ({ c, id: `curated:${v.key}:context:${i}` })),
      ...curated.words.flatMap((w) => [
        { c: { category: "grammar" as const, text: w.irab, sources: [] as string[] }, id: `curated:${v.key}:w${w.word}:irab` },
        ...w.lexical.map((c, i) => ({ c, id: `curated:${v.key}:w${w.word}:lexical:${i}` })),
        ...w.contextual.map((c, i) => ({ c, id: `curated:${v.key}:w${w.word}:contextual:${i}` })),
      ]),
    ];
    for (const { c, id } of claims) {
      const srcs = c.sources.map((s) => getSource(s)).filter(Boolean);
      docs.push({
        id,
        sourceId: c.sources[0] ?? "editorial",
        title: `Curated analysis (${curated.status}) — category: ${c.category}`,
        content: [
          `AR: ${c.text.ar}`,
          `EN: ${c.text.en}`,
          "uncertainty" in c && c.uncertainty ? `Uncertainty: ${c.uncertainty.en}` : "",
          srcs.length ? `Cites: ${srcs.map((s) => `${s!.author.en}, ${s!.title.en} [verification: ${s!.verification}]`).join("; ")}` : "Cites: editorial note (no external source)",
        ]
          .filter(Boolean)
          .join("\n"),
      });
    }
  }
  return docs;
}

/** Computed wording patterns for a verse (refrain, recurring phrases). Counts only: no interpretation. */
async function patternDoc(key: string): Promise<RetrievedDoc | null> {
  const { refrain, phrases } = await getVersePatterns(key);
  if (!refrain && !phrases.length) return null;
  return {
    id: `patterns:${key}`,
    sourceId: "qac-morphology-0.4",
    title: `Computed wording patterns for ${key} (mechanical counts over the Quranic Arabic Corpus word forms)`,
    content: [
      "These are mechanical counts of repeated wording (diacritics ignored). They say where wording recurs, not what the recurrence means.",
      refrain ? `The whole verse occurs word for word ${refrain.count} times, at: ${refrain.verses.join(", ")}` : "",
      ...phrases.map((p) => `Phrase "${p.text}" occurs ${p.count} times in ${p.verses.length} verses, e.g. ${p.verses.slice(0, 8).join(", ")}`),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

async function rootDoc(root: string): Promise<RetrievedDoc | null> {
  const entry = await getRoot(root);
  if (!entry) return null;
  const sample = await resolveLocations(entry.locs.slice(0, 8));
  const lemmas = Object.entries(entry.lemmas)
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `${l} (${n})`)
    .join("، ");
  return {
    id: `root:${root}`,
    sourceId: "qac-morphology-0.4",
    title: `Root ${spacedRoot(root)} (Quranic Arabic Corpus)`,
    content: [
      `Root: ${spacedRoot(root)}`,
      `Word occurrences in the Quran: ${entry.count}`,
      `Lemmas (count): ${lemmas}`,
      `First occurrences: ${sample.map((o) => `${o.location.split(":").slice(0, 2).join(":")} ${o.word.text}`).join(" | ")}`,
    ].join("\n"),
  };
}

export async function retrieve({ question, verseKey }: { question: string; verseKey?: string | null }) {
  const docs: RetrievedDoc[] = [];
  const seen = new Set<string>();
  const add = (d: RetrievedDoc | null) => {
    if (d && !seen.has(d.id) && docs.length < MAX_DOCS) {
      seen.add(d.id);
      docs.push(d);
    }
  };

  // 1. Verse in focus + neighbours (context engine).
  if (verseKey) {
    const [s, a] = verseKey.split(":").map(Number);
    (await verseDocs(s, a, true)).forEach(add);
    add(await patternDoc(`${s}:${a}`));
    // Root profiles for every word of the verse in focus (lexical engine).
    const focus = await getVerse(s, a);
    for (const r of new Set((focus?.words ?? []).map((w) => w.root).filter(Boolean) as string[])) add(await rootDoc(r));
    const { prev, next } = await getAdjacentKeys(s, a);
    for (const k of [prev, next]) if (k && k.surah === s) (await verseDocs(k.surah, k.ayah, false)).forEach(add);
  }

  // 2. Explicit references in the question, e.g. "96:2" or "2 : 255".
  for (const m of question.matchAll(/(\d{1,3})\s*:\s*(\d{1,3})/g)) {
    (await verseDocs(Number(m[1]), Number(m[2]), true)).forEach(add);
  }

  // 3. Arabic words in the question → roots and verse text matches.
  const tokens = [...new Set((question.match(/[\u0600-\u06FF]+/g) ?? []).map(normalizeArabic).filter((t) => t.length >= 3))]; // skip short function words (ما، في، من…)
  if (tokens.length) {
    const index = await getRootIndex();
    const normRoots = new Map(Object.keys(index).map((r) => [normalizeArabic(r), r]));
    for (const tok of tokens) {
      const r = normRoots.get(tok);
      if (r) add(await rootDoc(r));
      for (const res of (await search(tok, 6)).filter((x) => x.kind === "text").slice(0, 3)) {
        if (res.kind !== "text") continue;
        const v = await getVerse(res.surah, res.ayah);
        const w = v?.words[res.matchedWords[0] - 1];
        if (w?.root) add(await rootDoc(w.root));
        (await verseDocs(res.surah, res.ayah, false)).forEach(add);
      }
    }
  }
  return docs;
}

/** Extract [[doc-id]] citations from an answer and check each against the retrieved set. */
export function verifyCitations(answer: string, docs: RetrievedDoc[]) {
  const ids = new Set(docs.map((d) => d.id));
  const cited = [...new Set([...answer.matchAll(/\[\[([^\]\s]+)\]\]/g)].map((m) => m[1]))];
  return cited.map((id) => ({
    id,
    verified: ids.has(id),
    sourceId: docs.find((d) => d.id === id)?.sourceId ?? null,
  }));
}
