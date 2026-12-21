import "server-only";
import type { RetrievedDoc } from "@/lib/ai/retrieval";
import { getRootIndex, getSurah, getVerses } from "@/lib/quran/data";
import { describeSegment, particleLabel, spacedRoot } from "@/lib/quran/morphology";
import { getVersePatterns } from "@/lib/quran/patterns";
import { DEPTH_LIMITS, scopeKind, type AnalysisParams, type Facts } from "./report";

/** Ranges up to this many words get the word-by-word table and full morphology. */
const DETAIL_MAX_WORDS = 160;
const TOTAL_VERSES = 6236;

const verseOf = (loc: string) => loc.split(":").slice(0, 2).join(":");

/**
 * Compute the facts of a request from the corpus, and the documents handed to the model.
 * Nothing here is generated: it is the Tanzil text, the Quranic Arabic Corpus morphology,
 * and counts over them.
 */
export async function buildAnalysisInput(params: AnalysisParams): Promise<{ facts: Facts; docs: RetrievedDoc[] } | null> {
  const meta = await getSurah(params.surah);
  if (!meta) return null;
  const all = await getVerses(params.surah);
  const scope = all.slice(params.from - 1, params.to);
  if (!scope.length) return null;
  const limits = DEPTH_LIMITS[params.depth];
  const brief = (v: (typeof all)[number]) => ({ key: v.key, ayah: v.ayah, text: v.text });
  const before = all.slice(Math.max(0, params.from - 1 - params.window), params.from - 1);
  const after = all.slice(params.to, params.to + params.window);
  const inScope = new Set(scope.map((v) => v.key));

  const wordCount = scope.reduce((n, v) => n + v.words.length, 0);
  const detail = wordCount <= DETAIL_MAX_WORDS;

  // --- Roots: how often in the range, how often in the Quran ---
  const index = await getRootIndex();
  const rootCounts = new Map<string, number>();
  for (const v of scope) for (const w of v.words) if (w.root) rootCounts.set(w.root, (rootCounts.get(w.root) ?? 0) + 1);
  const rootVerses = (r: string) => new Set((index[r]?.locs ?? []).map(verseOf));
  const roots = [...rootCounts.entries()]
    .map(([root, n]) => ({ root, inScope: n, inQuran: index[root]?.count ?? n }))
    // Most telling first: frequent here relative to how common the root is overall.
    .sort((a, b) => b.inScope / Math.log(2 + b.inQuran) - a.inScope / Math.log(2 + a.inQuran))
    .slice(0, limits.roots);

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

  // --- Cross-reference candidates: verses outside the range sharing its roots, rarer roots weigh more ---
  const scores = new Map<string, { roots: Set<string>; score: number }>();
  for (const root of rootCounts.keys()) {
    const keys = rootVerses(root);
    const idf = Math.log(TOTAL_VERSES / Math.max(keys.size, 1));
    if (idf < 1.5) continue; // roots found in a large share of all verses say little
    for (const k of keys) {
      if (inScope.has(k)) continue;
      const cur = scores.get(k) ?? { roots: new Set<string>(), score: 0 };
      cur.roots.add(root);
      cur.score += idf;
      scores.set(k, cur);
    }
  }
  const minShared = Math.min(2, rootCounts.size);
  const ranked = [...scores.entries()]
    .filter(([, v]) => v.roots.size >= minShared)
    .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))
    .slice(0, limits.crossRefs);
  const crossRefs: Facts["crossRefs"] = [];
  for (const [key, v] of ranked) {
    const [s, a] = key.split(":").map(Number);
    const target = (await getVerses(s))[a - 1];
    if (!target) continue;
    const positions: Record<string, number> = {};
    for (const r of v.roots) positions[r] = target.words.findIndex((w) => w.root === r) + 1 || 1;
    crossRefs.push({ key, surah: s, ayah: a, text: target.text, sharedRoots: [...v.roots], positions });
  }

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
            pattern: w.stem.verbForm ? `${w.stem.verbForm.roman} ${w.stem.verbForm.pattern}` : null,
          })),
        )
      : [],
    roots,
    particles: particleList,
    crossRefs,
    refrains,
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
        title: `Morphology of ${v.key} (Quranic Arabic Corpus)`,
        content: v.words
          .map((w, i) => {
            const seg = w.segments.map((s) => `${s.form} (${describeSegment(s, "en")})`).join(" + ");
            return `${i + 1}. ${w.text} | root: ${w.root ? spacedRoot(w.root) : "none"} | lemma: ${w.lemma ?? "-"} | ${seg}${w.stem.verbForm ? ` | verb form ${w.stem.verbForm.roman} (${w.stem.verbForm.pattern})` : ""}`;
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
    docs.push({
      id: `root:${r.root}`,
      sourceId: "qac-morphology-0.4",
      title: `Root ${spacedRoot(r.root)} (Quranic Arabic Corpus)`,
      content: `Occurrences in the range: ${r.inScope}. Occurrences in the Quran: ${r.inQuran}, in ${rootVerses(r.root).size} verses.\nLemmas (count): ${lemmas}`,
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
  docs.push(...patternDocs);
  for (const c of crossRefs)
    docs.push({
      id: `xref:${c.key}`,
      sourceId: "tanzil-uthmani",
      title: `Cross-reference candidate ${c.key}. Shared roots (write one in "shared", without spaces): ${c.sharedRoots.join(" , ")}`,
      content: c.text,
    });

  return { facts, docs };
}

export async function getVerseCounts(): Promise<number[]> {
  const { getSurahs } = await import("@/lib/quran/data");
  return (await getSurahs()).map((s) => s.verses);
}
