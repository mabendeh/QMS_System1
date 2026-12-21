import "server-only";
import { normalizeArabic } from "./arabic";
import { getRootIndex, getSurahs, getVerses } from "./data";

/**
 * Term comparison (the evidence side of نفي الترادف / non-synonymy).
 *
 * A term is a root, optionally narrowed to some of its lemmas (الرحمن and الرحيم share a
 * root, so the comparison has to work at lemma level). Everything here is counted from
 * the Quranic Arabic Corpus: where each term occurs, in which kind of surah, with which
 * other roots, and where the two terms meet. It establishes usage, not meaning: whether a
 * distinction holds is a judgement made on top of this evidence, never by this file.
 */
export type Term = { label: string; root: string; lemmas?: string[] };

export type Occurrence = { key: string; surah: number; ayah: number; position: number; word: string; lemma: string | null };

export type TermProfile = {
  term: Term;
  count: number;
  verses: number;
  meccan: number;
  medinan: number;
  forms: { lemma: string; count: number }[];
  occurrences: Occurrence[];
  /** Roots found in this term's verses far more than in the other term's verses. */
  distinctive: { root: string; here: number; there: number }[];
};

export type Comparison = {
  a: TermProfile;
  b: TermProfile;
  /** Verses in which both terms occur: the places where the text itself sets them side by side. */
  together: { key: string; surah: number; ayah: number; text: string; a: number; b: number }[];
  /** Roots frequent around both terms. */
  shared: { root: string; a: number; b: number }[];
};

const norm = (s: string) => normalizeArabic(s);

export async function getOccurrences(term: Term): Promise<Occurrence[]> {
  const entry = (await getRootIndex())[term.root];
  if (!entry) return [];
  const want = term.lemmas?.length ? new Set(term.lemmas.map(norm)) : null;
  const out: Occurrence[] = [];
  const bySurah = new Map<number, string[]>();
  for (const l of entry.locs) {
    const s = Number(l.split(":")[0]);
    (bySurah.get(s) ?? bySurah.set(s, []).get(s)!).push(l);
  }
  for (const [s, locs] of [...bySurah].sort((x, y) => x[0] - y[0])) {
    const verses = await getVerses(s);
    for (const l of locs) {
      const [, a, w] = l.split(":").map(Number);
      const word = verses[a - 1]?.words[w - 1];
      if (!word || word.root !== term.root) continue;
      if (want && !(word.lemma && want.has(norm(word.lemma)))) continue;
      out.push({ key: `${s}:${a}`, surah: s, ayah: a, position: w, word: word.text, lemma: word.lemma ?? null });
    }
  }
  return out;
}

async function profile(term: Term, occ: Occurrence[]): Promise<Omit<TermProfile, "distinctive"> & { context: Map<string, number> }> {
  const surahs = await getSurahs();
  const keys = [...new Set(occ.map((o) => o.key))];
  const forms = new Map<string, number>();
  for (const o of occ) if (o.lemma) forms.set(o.lemma, (forms.get(o.lemma) ?? 0) + 1);
  // Roots that share a verse with the term (each root counted once per verse).
  const context = new Map<string, number>();
  for (const k of keys) {
    const [s, a] = k.split(":").map(Number);
    const v = (await getVerses(s))[a - 1];
    for (const r of new Set(v.words.map((w) => w.root).filter((r): r is string => Boolean(r) && r !== term.root))) context.set(r, (context.get(r) ?? 0) + 1);
  }
  return {
    term,
    count: occ.length,
    verses: keys.length,
    meccan: keys.filter((k) => surahs[Number(k.split(":")[0]) - 1].revelation === "meccan").length,
    medinan: keys.filter((k) => surahs[Number(k.split(":")[0]) - 1].revelation === "medinan").length,
    forms: [...forms].map(([lemma, count]) => ({ lemma, count })).sort((x, y) => y.count - x.count),
    occurrences: occ,
    context,
  };
}

export async function compareTerms(a: Term, b: Term): Promise<Comparison | null> {
  const [oa, ob] = await Promise.all([getOccurrences(a), getOccurrences(b)]);
  if (!oa.length || !ob.length) return null;
  const [pa, pb] = await Promise.all([profile(a, oa), profile(b, ob)]);

  const share = (p: typeof pa, r: string) => (p.context.get(r) ?? 0) / p.verses;
  const distinctive = (p: typeof pa, q: typeof pa, other: Term) =>
    [...p.context]
      .filter(([r, n]) => n >= Math.max(3, Math.ceil(p.verses * 0.04)) && r !== other.root)
      .map(([root, here]) => ({ root, here, there: q.context.get(root) ?? 0, lift: share(p, root) / (share(q, root) + 1 / (q.verses * 2)) }))
      .filter((x) => x.lift >= 2)
      .sort((x, y) => y.lift * Math.log(1 + y.here) - x.lift * Math.log(1 + x.here))
      .slice(0, 10)
      .map(({ root, here, there }) => ({ root, here, there }));

  const bKeys = new Map<string, number>();
  for (const o of ob) if (!bKeys.has(o.key)) bKeys.set(o.key, o.position);
  const together: Comparison["together"] = [];
  const seen = new Set<string>();
  for (const o of oa) {
    if (seen.has(o.key) || !bKeys.has(o.key)) continue;
    seen.add(o.key);
    const v = (await getVerses(o.surah))[o.ayah - 1];
    together.push({ key: o.key, surah: o.surah, ayah: o.ayah, text: v.text, a: o.position, b: bKeys.get(o.key)! });
  }

  const shared = [...pa.context]
    .filter(([r]) => pb.context.has(r) && r !== a.root && r !== b.root)
    .map(([root, n]) => ({ root, a: n, b: pb.context.get(root)!, w: Math.min(n / pa.verses, pb.context.get(root)! / pb.verses) }))
    .sort((x, y) => y.w - x.w)
    .slice(0, 10)
    .map(({ root, a: x, b: y }) => ({ root, a: x, b: y }));

  const strip = (p: typeof pa) => ({ term: p.term, count: p.count, verses: p.verses, meccan: p.meccan, medinan: p.medinan, forms: p.forms, occurrences: p.occurrences });
  return { a: { ...strip(pa), distinctive: distinctive(pa, pb, b) }, b: { ...strip(pb), distinctive: distinctive(pb, pa, a) }, together, shared };
}

/** The pairs the methodology asks to test. Each is a question to investigate, not a settled distinction. */
export const PAIRS: { id: string; a: Term; b: Term }[] = [
  { id: "nabi-rasul", a: { label: "النبي", root: "نبأ", lemmas: ["نَبِيّ"] }, b: { label: "الرسول", root: "رسل", lemmas: ["رَسُول"] } },
  { id: "kitab-quran", a: { label: "الكتاب", root: "كتب", lemmas: ["كِتاب"] }, b: { label: "القرآن", root: "قرأ", lemmas: ["قُرْءان"] } },
  { id: "iman-islam", a: { label: "الإيمان", root: "أمن", lemmas: ["إِيمان", "آمَنَ", "مُؤْمِن", "مُؤْمِنَة"] }, b: { label: "الإسلام", root: "سلم", lemmas: ["إِسْلام", "أَسْلَمَ", "مُسْلِم"] } },
  { id: "qalb-fuad", a: { label: "القلب", root: "قلب", lemmas: ["قَلْب"] }, b: { label: "الفؤاد", root: "فأد", lemmas: ["فُؤاد"] } },
  { id: "nazar-basar", a: { label: "النظر", root: "نظر", lemmas: ["نَظَرَ"] }, b: { label: "البصر", root: "بصر", lemmas: ["بَصَر", "أَبْصَرَ"] } },
  { id: "ilm-marifa", a: { label: "العلم", root: "علم", lemmas: ["عِلْم", "عَلِمَ"] }, b: { label: "المعرفة", root: "عرف", lemmas: ["عَرَفَ"] } },
  { id: "khawf-khashya", a: { label: "الخوف", root: "خوف", lemmas: ["خافَ", "خَوْف"] }, b: { label: "الخشية", root: "خشي" } },
  { id: "rahman-rahim", a: { label: "الرحمن", root: "رحم", lemmas: ["رَحْمٰن"] }, b: { label: "الرحيم", root: "رحم", lemmas: ["رَحِيم"] } },
  { id: "jaa-ata", a: { label: "جاء", root: "جيأ" }, b: { label: "أتى", root: "أتي", lemmas: ["أَتَى"] } },
];

export const getPair = (id: string) => PAIRS.find((p) => p.id === id);

/** Does a word (root + lemma) belong to a term? */
export const matchesTerm = (term: Term, root: string | null | undefined, lemma: string | null | undefined) =>
  root === term.root && (!term.lemmas?.length || (lemma != null && term.lemmas.some((l) => norm(l) === norm(lemma))));

/** Resolve free input (a root such as "قلب", spaced or not) to a term, or null. */
export async function termFromInput(input: string): Promise<Term | null> {
  const q = input.replace(/\s+/g, "").trim();
  if (!q) return null;
  const index = await getRootIndex();
  if (index[q]) return { label: [...q].join(" "), root: q };
  const n = norm(q);
  const root = Object.keys(index).find((r) => norm(r) === n);
  if (root) return { label: [...root].join(" "), root };
  // A lemma, written with or without diacritics, with or without the article.
  const bare = n.replace(/^ال/, "");
  for (const [r, e] of Object.entries(index)) {
    const hit = Object.keys(e.lemmas).find((l) => norm(l) === n || norm(l) === bare);
    if (hit) return { label: hit, root: r, lemmas: [hit] };
  }
  return null;
}
