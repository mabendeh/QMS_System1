import "server-only";
import type { RetrievedDoc } from "@/lib/ai/retrieval";
import { getRootIndex, getSurah, getSurahs, getVerses } from "@/lib/quran/data";
import { describeSegment, particleLabel, spacedRoot } from "@/lib/quran/morphology";
import { getVersePatterns } from "@/lib/quran/patterns";
import { compareTerms, matchesTerm, PAIRS, type Comparison } from "@/lib/quran/terms";
import { CONCEPTS, conceptsFor, LIMIT_EXAMPLES, limitExampleFor, SUMMARY_STATUS, WORKS } from "@/lib/shahrour/library";
import { DEPTH_LIMITS, scopeKind, type AnalysisParams, type Facts } from "./report";

/** Ranges up to this many words get the word-by-word table and full morphology. */
const DETAIL_MAX_WORDS = 160;
const TOTAL_VERSES = 6236;
/** Roots found in more than about a tenth of all verses (كون، أله، قول…) say little about a subject: ln(6236/624) ≈ 2.3. */
const MIN_IDF = 2.3;
const idfOf = (verses: number) => Math.log(TOTAL_VERSES / Math.max(verses, 1));
/**
 * Roots of generic words (كل، شيء، أحد، بعض، قال، كان، جعل، أتى، جاء، عمل) are not rare enough
 * to be cut by MIN_IDF but name no subject; they never link a verse to the range on their own.
 */
const GENERIC = new Set(["كلل", "شيأ", "أحد", "بعض", "قول", "كون", "جعل", "أتي", "جيأ", "عمل"]);

const verseOf = (loc: string) => loc.split(":").slice(0, 2).join(":");

/** A verified passage of Shahrour's books, as stored in `library_passages` (see report-store). */
export type Passage = {
  id: string;
  work: string;
  edition: string | null;
  chapter: string | null;
  page: string;
  quotation: string | null;
  summary: string;
  verses: string[];
  concept: string | null;
};

const comparisons = new Map<string, Promise<Comparison | null>>();
/** Pair comparisons are expensive (every occurrence of both terms) and never change: computed once per process. */
export const getComparison = (id: string) => {
  const p = PAIRS.find((x) => x.id === id);
  if (!p) return Promise.resolve(null);
  if (!comparisons.has(id)) comparisons.set(id, compareTerms(p.a, p.b));
  return comparisons.get(id)!;
};

/**
 * The evidence of a request, computed from the corpus and the library, and the documents
 * handed to the model. Nothing here is generated: it is the Tanzil text, the Quranic Arabic
 * Corpus morphology, counts over them, and the library's labelled summaries.
 */
export async function buildAnalysisInput(
  params: AnalysisParams,
  opts: { passages?: Passage[] } = {},
): Promise<{ facts: Facts; docs: RetrievedDoc[] } | null> {
  const meta = await getSurah(params.surah);
  if (!meta) return null;
  const all = await getVerses(params.surah);
  const scope = all.slice(params.from - 1, params.to);
  if (!scope.length) return null;
  const limits = DEPTH_LIMITS[params.depth];
  const surahs = await getSurahs();
  const brief = (v: (typeof all)[number]) => ({ key: v.key, ayah: v.ayah, text: v.text });
  const before = all.slice(Math.max(0, params.from - 1 - params.window), params.from - 1);
  const after = all.slice(params.to, params.to + params.window);
  const inScope = new Set(scope.map((v) => v.key));
  const scopeKeys = [...inScope];

  const wordCount = scope.reduce((n, v) => n + v.words.length, 0);
  const detail = wordCount <= DETAIL_MAX_WORDS;
  const scopeWords = scope.flatMap((v) => v.words);

  // --- Roots: how often in the range, how often in the Quran ---
  const index = await getRootIndex();
  const rootCounts = new Map<string, number>();
  for (const w of scopeWords) if (w.root) rootCounts.set(w.root, (rootCounts.get(w.root) ?? 0) + 1);
  const rootVerses = (r: string) => new Set((index[r]?.locs ?? []).map(verseOf));
  const roots = [...rootCounts.entries()]
    .map(([root, n]) => ({ root, inScope: n, inQuran: index[root]?.count ?? n }))
    // Most telling first: frequent here relative to how common the root is overall.
    .sort((a, b) => b.inScope / Math.log(2 + b.inQuran) - a.inScope / Math.log(2 + a.inQuran))
    .slice(0, limits.roots);

  // --- Thematic tartil, per key root: its spread across the Quran ---
  const telling = roots.filter((r) => !GENERIC.has(r.root) && idfOf(rootVerses(r.root).size) >= MIN_IDF);
  const terms: Facts["terms"] = (telling.length ? telling : roots).slice(0, 8).map(({ root }) => {
    const keys = [...rootVerses(root)];
    const outside = keys.filter((k) => !inScope.has(k));
    return {
      root,
      verses: keys.length,
      meccan: keys.filter((k) => surahs[Number(k.split(":")[0]) - 1].revelation === "meccan").length,
      medinan: keys.filter((k) => surahs[Number(k.split(":")[0]) - 1].revelation === "medinan").length,
      sample: outside.slice(0, 12),
    };
  });

  // --- Particles (coarse tag P in the corpus) ---
  const particles = new Map<string, Facts["particles"][number]>();
  for (const v of scope)
    v.words.forEach((w, i) => {
      for (const seg of w.segments) {
        if (seg.coarse !== "P") continue;
        const id = `${seg.pos}|${seg.lemma ?? seg.form}`;
        const p = particles.get(id) ?? { form: seg.lemma ?? seg.form, label: particleLabel(seg.pos), lemma: seg.lemma ?? null, count: 0, at: [] };
        p.count++;
        if (p.at.length < 12) p.at.push({ key: v.key, position: i + 1 });
        particles.set(id, p);
      }
    });
  const particleList = [...particles.values()].sort((a, b) => b.count - a.count).slice(0, 40);

  // --- Tartil candidates: verses outside the range sharing its roots, rarer roots weigh more ---
  const scores = new Map<string, { roots: Set<string>; score: number }>();
  for (const root of rootCounts.keys()) {
    const keys = rootVerses(root);
    const idf = idfOf(keys.size);
    if (idf < MIN_IDF || GENERIC.has(root)) continue;
    for (const k of keys) {
      if (inScope.has(k)) continue;
      const cur = scores.get(k) ?? { roots: new Set<string>(), score: 0 };
      cur.roots.add(root);
      cur.score += idf;
      scores.set(k, cur);
    }
  }
  const minShared = Math.min(2, [...rootCounts.keys()].filter((r) => !GENERIC.has(r) && idfOf(rootVerses(r).size) >= MIN_IDF).length || 1);
  // Each candidate must share at least one key root: the rarest subject roots of the range that
  // occur elsewhere at all (a root found only here cannot link anything).
  const keyRoots = new Set(
    [...rootCounts.keys()]
      .filter((r) => !GENERIC.has(r) && [...rootVerses(r)].some((k) => !inScope.has(k)))
      .map((r) => ({ r, idf: idfOf(rootVerses(r).size) }))
      .filter((x) => x.idf >= MIN_IDF)
      .sort((a, b) => b.idf - a.idf)
      .slice(0, Math.max(4, Math.ceil(rootCounts.size / 3)))
      .map((x) => x.r),
  );
  const rank = (min: number) =>
    [...scores.entries()]
      .filter(([, v]) => v.roots.size >= min && [...v.roots].some((r) => keyRoots.has(r)))
      .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))
      .slice(0, limits.crossRefs);
  // A short range may share only one subject root with any other verse: then single-root links are shown.
  let ranked = rank(minShared);
  if (ranked.length < 3 && minShared > 1) ranked = [...ranked, ...rank(1).filter(([k]) => !ranked.some(([x]) => x === k))].slice(0, limits.crossRefs);
  const crossRefs: Facts["crossRefs"] = [];
  for (const [key, v] of ranked) {
    const [s, a] = key.split(":").map(Number);
    const target = (await getVerses(s))[a - 1];
    if (!target) continue;
    const positions: Record<string, number> = {};
    for (const r of v.roots) positions[r] = target.words.findIndex((w) => w.root === r) + 1 || 1;
    crossRefs.push({ key, surah: s, ayah: a, text: target.text, sharedRoots: [...v.roots], positions });
  }

  // --- Synonymy questions raised by the range ---
  const pairs: Facts["pairs"] = [];
  const pairDocs: RetrievedDoc[] = [];
  for (const p of PAIRS) {
    const hasA = scopeWords.some((w) => matchesTerm(p.a, w.root, w.lemma));
    const hasB = scopeWords.some((w) => matchesTerm(p.b, w.root, w.lemma));
    if (!hasA && !hasB) continue;
    const c = await getComparison(p.id);
    if (!c) continue;
    pairs.push({
      id: p.id,
      a: { label: p.a.label, count: c.a.count, verses: c.a.verses },
      b: { label: p.b.label, count: c.b.count, verses: c.b.verses },
      together: c.together.length,
      inRange: hasA && hasB ? "both" : hasA ? "a" : "b",
    });
    const side = (x: typeof c.a) =>
      `${x.term.label}: ${x.count} occurrences in ${x.verses} verses (${x.meccan} Meccan, ${x.medinan} Medinan). Forms: ${x.forms.map((f) => `${f.lemma} ${f.count}`).join("، ")}. Roots far more frequent in its verses than in the other term's: ${x.distinctive.map((d) => `${spacedRoot(d.root)} (${d.here} vs ${d.there})`).join("، ") || "none"}.`;
    pairDocs.push({
      id: `pair:${p.id}`,
      sourceId: "qac-morphology-0.4",
      title: `Synonymy question ${p.a.label} / ${p.b.label} (counted usage, no interpretation)`,
      content: [
        side(c.a),
        side(c.b),
        `Roots common around both: ${c.shared.map((s) => `${spacedRoot(s.root)} (${s.a}/${s.b})`).join("، ") || "none"}.`,
        `Verses where both occur (${c.together.length}): ${c.together.slice(0, 20).map((t) => `${t.key} ${t.text}`).join(" | ") || "none"}`,
      ].join("\n"),
    });
  }

  // --- Shahrour's framework: concepts and limits example touching the range ---
  const matched = conceptsFor(
    scopeWords.map((w) => ({ root: w.root ?? null, lemma: w.lemma ?? null })),
    scopeKeys,
  );
  const limitEx = limitExampleFor(scopeKeys);
  const passages = (opts.passages ?? []).filter((p) => p.verses.some((v) => inScope.has(v)) || (p.concept && matched.some((c) => c.id === p.concept)));

  // --- Verses of the range that recur word for word ---
  const refrains: Facts["refrains"] = [];
  const patternDocs: RetrievedDoc[] = [];
  if (scope.length <= 40) {
    for (const v of scope) {
      const { refrain, phrases } = await getVersePatterns(v.key);
      if (refrain) refrains.push({ key: v.key, count: refrain.count });
      if (refrain || (detail && phrases.length))
        patternDocs.push({
          id: `patterns:${v.key}`,
          sourceId: "qac-morphology-0.4",
          title: `Computed wording patterns for ${v.key} (mechanical counts, no interpretation)`,
          content: [
            refrain ? `The whole verse occurs word for word ${refrain.count} times, at: ${refrain.verses.join(", ")}` : "",
            ...(detail ? phrases.map((p) => `Phrase "${p.text}" occurs ${p.count} times, e.g. ${p.verses.slice(0, 6).join(", ")}`) : []),
          ]
            .filter(Boolean)
            .join("\n"),
        });
    }
  }

  const facts: Facts = {
    kind: scopeKind(params, meta.verses),
    surah: { number: meta.number, nameAr: meta.nameAr, transliteration: meta.transliteration, revelation: meta.revelation, verses: meta.verses },
    verses: scope.map(brief),
    before: before.map(brief),
    after: after.map(brief),
    detail,
    words: detail
      ? scope.flatMap((v) =>
          v.words.map((w, i) => ({
            key: v.key,
            position: i + 1,
            text: v.tanzilWords?.[i] ?? w.text,
            root: w.root ?? null,
            lemma: w.lemma ?? null,
            pos: w.stem.posTerm,
            morphology: { ar: w.segments.map((s) => describeSegment(s, "ar")).join(" + "), en: w.segments.map((s) => describeSegment(s, "en")).join(" + ") },
            pattern: w.stem.verbForm ? `${w.stem.verbForm.roman} ${w.stem.verbForm.pattern}` : null,
            inQuran: w.root ? (index[w.root]?.count ?? null) : null,
          })),
        )
      : [],
    roots,
    particles: particleList,
    terms,
    crossRefs,
    refrains,
    pairs,
    concepts: matched.map((c) => c.id),
    limitExample: limitEx ? { type: limitEx.type, verses: limitEx.verses } : null,
    verifiedPassages: passages.length,
  };

  // --- Documents for the model (each id can be cited as evidence) ---
  const docs: RetrievedDoc[] = [];
  for (const v of scope) docs.push({ id: `verse:${v.key}`, sourceId: "tanzil-uthmani", title: `Quran ${v.key} (in the range under analysis)`, content: v.text });
  for (const v of [...before, ...after])
    docs.push({ id: `verse:${v.key}`, sourceId: "tanzil-uthmani", title: `Quran ${v.key} (context, ${v.ayah < params.from ? "before" : "after"} the range)`, content: v.text });
  if (detail)
    for (const v of scope)
      docs.push({
        id: `morph:${v.key}`,
        sourceId: "qac-morphology-0.4",
        title: `Morphology of ${v.key} (Quranic Arabic Corpus). Words are numbered by position.`,
        content: v.words
          .map((w, i) => {
            const seg = w.segments.map((s) => `${s.form} (${describeSegment(s, "en")})`).join(" + ");
            return `${i + 1}. ${v.tanzilWords?.[i] ?? w.text} | root: ${w.root ? spacedRoot(w.root) : "none"} | lemma: ${w.lemma ?? "-"} | ${seg}${w.stem.verbForm ? ` | verb form ${w.stem.verbForm.roman} (${w.stem.verbForm.pattern})` : ""}`;
          })
          .join("\n"),
      });
  for (const r of roots) {
    const entry = index[r.root];
    if (!entry) continue;
    const lemmas = Object.entries(entry.lemmas)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([l, n]) => `${l} (${n})`)
      .join("، ");
    const t = terms.find((x) => x.root === r.root);
    docs.push({
      id: `root:${r.root}`,
      sourceId: "qac-morphology-0.4",
      title: `Root ${spacedRoot(r.root)} (Quranic Arabic Corpus)`,
      content: [
        `Occurrences in the range: ${r.inScope}. Occurrences in the Quran: ${r.inQuran}, in ${rootVerses(r.root).size} verses${t ? ` (${t.meccan} in Meccan surahs, ${t.medinan} in Medinan)` : ""}.`,
        `Lemmas (count): ${lemmas}`,
        t?.sample.length ? `Other verses with this root, first in mushaf order: ${t.sample.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  docs.push({
    id: "particles",
    sourceId: "qac-morphology-0.4",
    title: "Particles in the range (Quranic Arabic Corpus tags)",
    content: particleList.length
      ? particleList.map((p) => `${p.form} | ${p.label.en} | ${p.count}x | at ${p.at.map((x) => `${x.key} word ${x.position}`).join(", ")}`).join("\n")
      : "The corpus tags no particles in this range.",
  });
  docs.push(...patternDocs, ...pairDocs);
  for (const c of crossRefs)
    docs.push({
      id: `xref:${c.key}`,
      sourceId: "tanzil-uthmani",
      title: `Tartil candidate ${c.key}. Shared roots (write one in "shared", without spaces): ${c.sharedRoots.join(" , ")}`,
      content: c.text,
    });

  const workTitle = (id: string) => WORKS.find((w) => w.id === id)?.title.ar ?? id;
  for (const c of matched)
    docs.push({
      id: `shahrour:${c.id}`,
      sourceId: "editorial",
      title: `Library note on Shahrour's framework: ${c.term.en} (${c.term.ar}). STATUS: ${SUMMARY_STATUS.en} Never quote it as his words.`,
      content: [
        `His framework (editorial summary): ${c.shahrour.en}`,
        `The usual understanding: ${c.mainstream.en}`,
        `Main objections: ${c.critique.en}`,
        `Open question: ${c.open.en}`,
        c.verses.length ? `Verses central to the discussion: ${c.verses.join(", ")}` : "",
        `Works where he develops it (titles only, no text held): ${c.works.map(workTitle).join("؛ ")}`,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  docs.push({
    id: "shahrour:limits-cases",
    sourceId: "editorial",
    title: `The six cases of Shahrour's theory of limits, with the examples usually associated with each. STATUS: ${SUMMARY_STATUS.en}`,
    content: LIMIT_EXAMPLES.map((e) => `${e.type}: ${e.label.en} (${e.label.ar}); example: ${e.topic.en}, ${e.verses.join(", ")}`).join("\n") +
      `\n${limitEx ? `A verse of this range (${limitEx.verses.filter((v) => inScope.has(v)).join(", ")}) is one of the examples usually associated with the case "${limitEx.type}".` : "No verse of this range is one of these examples: any classification is an application, not his documented position."}`,
  });
  for (const p of passages)
    docs.push({
      id: `passage:${p.id}`,
      sourceId: p.work,
      title: `VERIFIED passage of Muhammad Shahrour: ${workTitle(p.work)}${p.edition ? `, ${p.edition}` : ""}${p.chapter ? `, ${p.chapter}` : ""}, p. ${p.page}`,
      content: [p.quotation ? `Exact wording: «${p.quotation}»` : "", `Summary: ${p.summary}`, `Verses: ${p.verses.join(", ")}`].filter(Boolean).join("\n"),
    });

  return { facts, docs };
}

export async function getVerseCounts(): Promise<number[]> {
  return (await getSurahs()).map((s) => s.verses);
}

export { CONCEPTS };
