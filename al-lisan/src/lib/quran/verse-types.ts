import "server-only";
import { normalizeArabic, stripDiacritics } from "./arabic";
import { getSurahs, getVerses, type Verse } from "./data";

/**
 * Kinds of discourse (نوع الطرح): narrative, law, creation, hereafter, parable, supplication,
 * argument. A verse is classed by the Quran's own vocabulary for each kind, counted from the
 * morphology: a proper name of a person or people for narrative, the vocabulary of rulings for
 * law, and so on. The words that decided are kept and shown, so the reader can check every
 * label. It is a reading aid computed from words, not a judgement on meaning; a verse with
 * none of these words is labelled as general address.
 */
import { TYPE_LABEL, VERSE_TYPES, type VerseType } from "./verse-type-meta";

export { TYPE_LABEL, VERSE_TYPES, type VerseType };

const bare = (s?: string | null) => (s ? stripDiacritics(s).replace(/[ٱأإآ]/g, "ا") : "");
const B = (xs: string[]) => new Set(xs.map(bare));

/** Vocabulary of each kind: roots (any word of the root) and lemmas (that word only). */
const VOCAB: Partial<Record<VerseType, { roots?: Set<string>; lemmas?: Set<string>; weight: number }[]>> = {
  law: [
    { roots: new Set(["طلق", "نكح", "رضع", "ورث", "صوم", "فرض", "حلل", "حرم", "وصي", "ربو", "جلد", "سرق", "زني", "رهن"]), weight: 2 },
    { lemmas: B(["زكاة", "قصاص", "كفارة", "حج", "عمرة", "صلاة", "صدقة"]), weight: 2 },
  ],
  theology: [
    { roots: new Set(["عبد"]), weight: 1 },
    { lemmas: B(["إله", "ملك", "غيب", "رب", "إيمان", "آمن", "مؤمن", "كافر", "كفر", "شرك", "أشرك", "مشرك", "وحي", "رسول", "نبي"]), weight: 1 },
  ],
  guidance: [
    { roots: new Set(["توب", "صبر", "شكر", "هدي", "غفر", "ضلل"]), weight: 1 },
    { lemmas: B(["تقوى", "اتقى", "متقين", "ذكرى", "موعظة", "بشرى"]), weight: 1 },
  ],
  ethics: [
    { roots: new Set(["عدل", "قسط", "عفو", "وفي", "بخل", "كذب"]), weight: 2 },
    { lemmas: B(["صدق", "صادق", "أمانة", "إحسان", "محسن", "ظلم", "ظالم", "والد", "يتيم", "مسكين", "فاحشة"]), weight: 1 },
  ],
  creation: [
    { roots: new Set(["شمس", "قمر", "نجم", "ليل", "خلق", "مطر", "نبت", "ريح", "جبل", "فلك", "أرض"]), weight: 1 },
    { lemmas: B(["سماء"]), weight: 1 },
  ],
  hereafter: [
    { roots: new Set(["عذب", "بعث", "حشر", "جزي"]), weight: 2 },
    { lemmas: B(["قيامة", "جنة", "نار", "جهنم", "ساعة", "جحيم", "سعير", "فردوس"]), weight: 2 },
  ],
  self: [
    { roots: new Set(["عقل", "فكر"]), weight: 1 },
    { lemmas: B(["نفس", "قلب", "فؤاد", "صدر", "هوى", "زكى", "تزكى", "ألباب"]), weight: 2 },
  ],
};
/** Lemmas whose bare letters collide with another word (دَيْن debt / دِين religion): matched with their vowels. */
const LAW_EXACT = new Set(["دَيْن", "تَدايَن"]);
/** Proper names that are not characters of a narrative: God, the Prophet, the Quran, the unseen places, Satan. */
const NOT_NARRATIVE = B(["الله", "محمد", "احمد", "قرءان", "جنة", "جهنم", "عدن", "فردوس", "سقر", "شيطان", "ابليس"]);

export type Classified = {
  key: string;
  ayah: number;
  /** Primary kind: the highest score. */
  type: VerseType;
  /** Other kinds with real weight in the verse (score ≥ 2). */
  secondary: VerseType[];
  confidence: "high" | "medium" | "low";
  /** The words that decided the primary kind. */
  triggers: string[];
  /** The words behind each kind found, for the evidence view. */
  evidence: Partial<Record<VerseType, string[]>>;
  names: string[];
  /** Has a perfect verb in the third person: the verse narrates. */
  narrates: boolean;
};

const PRIORITY: VerseType[] = ["law", "story", "parable", "hereafter", "argument", "ethics", "self", "guidance", "creation", "theology"];

export function classifyVerse(v: Verse): Classified {
  const score = Object.fromEntries(VERSE_TYPES.map((t) => [t, 0])) as Record<VerseType, number>;
  const trig: Partial<Record<VerseType, string[]>> = {};
  const names: string[] = [];
  let narrates = false;
  const hit = (t: VerseType, w: string, n = 1) => { score[t] += n; (trig[t] ??= []).push(w); };
  v.words.forEach((w, i) => {
    const shown = v.tanzilWords?.[i] ?? w.text;
    const lemma = bare(w.lemma);
    const stem = w.stem;
    if (stem?.aspect?.en === "Perfect verb" && stem.person?.en === "3rd person") narrates = true;
    if (stem?.pos === "PN" && !NOT_NARRATIVE.has(lemma)) { hit("story", shown, 2); names.push(w.lemma ?? w.text); }
    for (const [type, rules] of Object.entries(VOCAB) as [VerseType, NonNullable<(typeof VOCAB)["law"]>][]) {
      const r = rules.find((x) => (x.roots && w.root && x.roots.has(w.root)) || (x.lemmas && lemma && x.lemmas.has(lemma)));
      if (r) hit(type, shown, r.weight);
    }
    if (w.lemma && LAW_EXACT.has(w.lemma)) hit("law", shown, 2);
    if (w.root === "أخر" && w.lemma === "آخِر" && stem?.gender?.en === "feminine" && stem?.number?.en !== "plural") hit("hereafter", shown, 2);
    if (w.root === "مثل" && lemma === "مثل" && stem?.pos === "N") hit("parable", shown, 3);
    if (w.root === "قول" && stem?.aspect?.en === "Imperative verb") hit("argument", shown);
    if (w.root === "سأل" && stem?.aspect?.en === "Imperfect verb" && w.segments.some((s) => s.isSuffix)) hit("argument", shown, 2);
    if ((w.root === "برهن") || (w.root === "حجج" && lemma === "حجة")) hit("argument", shown, 2);
  });
  const text = normalizeArabic(v.text);
  if (/يا ?ايها الذين امنوا/.test(text) && score.law) hit("law", "يَا أَيُّهَا الَّذِينَ آمَنُوا", 2);
  if (/يوم (الدين|القيامه|الفصل|الحساب|البعث)/.test(text)) hit("hereafter", "يَوْمِ الدِّينِ / يَوْمَ الْقِيَامَةِ", 2);
  if (/كتب عليكم/.test(text)) hit("law", "كُتِبَ عَلَيْكُمْ", 2);
  if (/(^| )ربنا( |$)/.test(text)) hit("guidance", "رَبَّنَا", 2);
  if (/(^| )(افلا|ارايتم|ارايت|الم تر)( |$)/.test(text)) hit("argument", "أَفَلَا / أَرَأَيْتَ / أَلَمْ تَرَ", 2);
  if (/(^| )(اذ|واذ)( |$)/.test(text) && score.story) score.story += 1;

  let best: VerseType = "general";
  for (const t of PRIORITY) if (score[t] > (best === "general" ? 0 : score[best])) best = t;
  const top = best === "general" ? 0 : score[best];
  const secondary = PRIORITY.filter((t) => t !== best && score[t] >= 2).sort((a, b) => score[b] - score[a]).slice(0, 3);
  const evidence = Object.fromEntries(Object.entries(trig).map(([k, ws]) => [k, [...new Set(ws)].slice(0, 6)])) as Partial<Record<VerseType, string[]>>;
  return {
    key: v.key,
    ayah: v.ayah,
    type: best,
    secondary,
    confidence: top >= 4 ? "high" : top >= 2 ? "medium" : "low",
    triggers: evidence[best] ?? [],
    evidence,
    names: [...new Set(names)],
    narrates,
  };
}

/**
 * A narrative goes on after the verse that names its characters: a following verse that
 * narrates (a perfect verb in the third person) and has no strong kind of its own continues
 * the story. Its own kind is kept as a secondary kind.
 */
export function continueNarratives(verses: Classified[]): Classified[] {
  const out = [...verses];
  for (let i = 1; i < out.length; i++) {
    const v = out[i];
    if (out[i - 1].type === "story" && v.type !== "story" && v.type !== "law" && v.confidence !== "high" && (v.narrates || v.type === "general")) {
      out[i] = { ...v, type: "story", secondary: v.type === "general" ? v.secondary : [v.type, ...v.secondary.filter((t) => t !== v.type)].slice(0, 3), confidence: "low", triggers: [] };
    }
  }
  return out;
}

export type Segment = { from: number; to: number; type: VerseType; triggers: string[]; names: string[] };

/**
 * The flow of a surah: consecutive verses of one kind joined into a segment. A general verse
 * joins the segment before it (or after, at the start), and a single verse between two
 * segments of the same kind is joined to them, so the flow reads as passages, not as noise.
 */
export function segmentsOf(verses: Classified[]): Segment[] {
  const types = verses.map((v) => v.type);
  for (let i = 0; i < types.length; i++) if (types[i] === "general") types[i] = i > 0 ? types[i - 1] : "general";
  const firstReal = types.find((t) => t !== "general");
  for (let i = 0; i < types.length && types[i] === "general"; i++) if (firstReal) types[i] = firstReal;
  for (let i = 1; i < types.length - 1; i++) if (types[i - 1] === types[i + 1] && types[i] !== types[i - 1]) types[i] = types[i - 1];
  const out: Segment[] = [];
  verses.forEach((v, i) => {
    const last = out.at(-1);
    if (last && last.type === types[i]) {
      last.to = v.ayah;
      if (v.type === types[i]) last.triggers.push(...v.triggers);
      last.names.push(...v.names);
    } else out.push({ from: v.ayah, to: v.ayah, type: types[i], triggers: v.type === types[i] ? [...v.triggers] : [], names: [...v.names] });
  });
  // A one-verse passage inside a long surah is a turn within a passage, not a passage: join it to the one before.
  const minLen = verses.length > 40 ? 2 : 1;
  const merged: Segment[] = [];
  for (const g of out) {
    const prev = merged.at(-1);
    if (prev && g.to - g.from + 1 < minLen) {
      prev.to = g.to;
      prev.names.push(...g.names);
    } else merged.push(g);
  }
  return merged.map((s) => ({ ...s, triggers: topWords(s.triggers, 4), names: [...new Set(s.names)].slice(0, 6) }));
}

function topWords(words: string[], n: number) {
  const c = new Map<string, number>();
  for (const w of words) c.set(w, (c.get(w) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
}

export type SurahStudy = { surah: number; verses: Classified[]; segments: Segment[]; mix: Record<VerseType, number> };

const cache = new Map<number, Promise<SurahStudy>>();
export function getSurahStudy(surah: number): Promise<SurahStudy> {
  if (!cache.has(surah))
    cache.set(
      surah,
      (async () => {
        const verses = continueNarratives((await getVerses(surah)).map(classifyVerse));
        const mix = Object.fromEntries(VERSE_TYPES.map((t) => [t, 0])) as Record<VerseType, number>;
        for (const v of verses) mix[v.type]++;
        return { surah, verses, segments: segmentsOf(verses), mix };
      })(),
    );
  return cache.get(surah)!;
}

let allCache: Promise<Record<VerseType, number>[]> | null = null;
/** The mix of kinds in every surah, for the surah picker. */
export const getAllMixes = () => (allCache ??= (async () => Promise.all((await getSurahs()).map((s) => getSurahStudy(s.number).then((x) => x.mix))))());

export type TypePassage = Segment & { surah: number };
const typeCache = new Map<VerseType, Promise<TypePassage[]>>();
/** Every passage of one kind across the Quran, in mushaf order: the «explore by kind of discourse» index. */
export function getPassagesOfType(type: VerseType): Promise<TypePassage[]> {
  if (!typeCache.has(type))
    typeCache.set(
      type,
      (async () => {
        const out: TypePassage[] = [];
        for (const s of await getSurahs()) for (const g of (await getSurahStudy(s.number)).segments) if (g.type === type) out.push({ ...g, surah: s.number });
        return out;
      })(),
    );
  return typeCache.get(type)!;
}
