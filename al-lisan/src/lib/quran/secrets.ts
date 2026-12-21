import "server-only";
import { getRootIndex, getSurahs, getVerses } from "./data";
import type { ParsedWord } from "./morphology";

/**
 * «أسرار القرآن»: a lab that checks popular claims about hidden patterns in the Quran
 * against the Quranic Arabic Corpus instead of repeating them.
 *
 * Every number on the page is counted here, from the corpus, under a counting rule that is
 * named and shown. A claim is never declared true or false in the abstract: the page shows
 * which rules reach the claimed number, whether the SAME rule does so for every word in the
 * claim, and how often equal counts happen anyway (the base rate a pattern has to beat).
 */

export type Bi = { ar: string; en: string };

/** A word as the claim counts it: a root narrowed to lemmas, optionally to a part of speech or gender. */
export type ClaimTerm = { label: Bi; root: string; lemmas: string[]; pos?: string[]; feminine?: boolean };

export type Claim = { id: string; claim: Bi; number: number; terms: ClaimTerm[]; note?: Bi };

export const METHODS = ["bare", "singular", "lemma", "root"] as const;
export type Method = (typeof METHODS)[number];

export const METHOD_LABEL: Record<Method, Bi> = {
  bare: { ar: "المفرد بلا ضمير متصل", en: "Singular, no attached pronoun" },
  singular: { ar: "المفرد بكل لواحقه", en: "Singular, any affixes" },
  lemma: { ar: "كل صيغ الكلمة (مفرد ومثنى وجمع)", en: "Every form of the word (singular, dual, plural)" },
  root: { ar: "كل مشتقات الجذر", en: "Every derivative of the root" },
};

/**
 * The claims most often circulated in Arabic «numerical miracle» material. The claimed
 * numbers are the ones those lists give; the counts are ours.
 */
export const CLAIMS: Claim[] = [
  {
    id: "yawm",
    claim: { ar: "كلمة «يوم» وردت ٣٦٥ مرة، بعدد أيام السنة الشمسية", en: "«Day» (yawm) occurs 365 times, the days of a solar year" },
    number: 365,
    terms: [{ label: { ar: "يوم", en: "yawm (day)" }, root: "يوم", lemmas: ["يَوْم"] }],
    note: {
      ar: "يُصحَّح الرقم عادةً باستبعاد «يومئذ» وصيغ أخرى، وهذا اختيار يُتَّخذ بعد معرفة النتيجة. والتقويم الذي يعتمده القرآن قمري (٣٥٤ أو ٣٥٥ يوماً).",
      en: "The figure is usually rescued by excluding «yawma'idhin» and other forms, a choice made after seeing the result. The Quran's own calendar is lunar (354 or 355 days).",
    },
  },
  {
    id: "shahr",
    claim: { ar: "كلمة «شهر» وردت ١٢ مرة، بعدد شهور السنة", en: "«Month» (shahr) occurs 12 times, the months of a year" },
    number: 12,
    terms: [{ label: { ar: "شهر", en: "shahr (month)" }, root: "شهر", lemmas: ["شَهْر"] }],
  },
  {
    id: "malaika-shayatin",
    claim: { ar: "«الملائكة» و«الشياطين»: ٨٨ مرة لكل منهما", en: "«Angels» and «devils»: 88 times each" },
    number: 88,
    terms: [
      { label: { ar: "ملَك / ملائكة", en: "malak / mala'ika (angel)" }, root: "ملك", lemmas: ["مَلَك"] },
      { label: { ar: "شيطان / شياطين", en: "shaytan / shayatin (devil)" }, root: "شطن", lemmas: ["شَيْطان"] },
    ],
  },
  {
    id: "dunya-akhira",
    claim: { ar: "«الدنيا» و«الآخرة»: ١١٥ مرة لكل منهما", en: "«This world» and «the Hereafter»: 115 times each" },
    number: 115,
    terms: [
      { label: { ar: "الدنيا", en: "al-dunya" }, root: "دنو", lemmas: ["دُنْيا"] },
      { label: { ar: "الآخرة", en: "al-akhira" }, root: "أخر", lemmas: ["آخِر"], feminine: true },
    ],
    note: {
      ar: "«الآخرة» في المدونة صيغة مؤنثة من مدخل «آخِر»، فعدُّها يتطلب حصر المؤنث، وهو قيد لا يُطبَّق على «الدنيا».",
      en: "In the corpus «al-akhira» is the feminine of the entry «akhir», so counting it needs a feminine-only filter that «al-dunya» does not.",
    },
  },
  {
    id: "rajul-imraa",
    claim: { ar: "«الرجل» و«المرأة»: ٢٤ مرة لكل منهما", en: "«Man» and «woman»: 24 times each" },
    number: 24,
    terms: [
      { label: { ar: "رجل", en: "rajul (man)" }, root: "رجل", lemmas: ["رَجُل"] },
      { label: { ar: "امرأة", en: "imra'a (woman)" }, root: "مرأ", lemmas: ["امْرَأَت"] },
    ],
  },
  {
    id: "kufr-iman",
    claim: { ar: "«الكفر» و«الإيمان»: ٢٥ مرة لكل منهما", en: "«Disbelief» and «faith»: 25 times each" },
    number: 25,
    terms: [
      { label: { ar: "كُفر", en: "kufr (disbelief)" }, root: "كفر", lemmas: ["كُفْر"] },
      { label: { ar: "إيمان", en: "iman (faith)" }, root: "أمن", lemmas: ["إِيمان"] },
    ],
  },
  {
    id: "hayat-mawt",
    claim: { ar: "«الحياة» و«الموت»: ١٤٥ مرة لكل منهما", en: "«Life» and «death»: 145 times each" },
    number: 145,
    terms: [
      { label: { ar: "حياة", en: "hayat (life)" }, root: "حيي", lemmas: ["حَياة"] },
      { label: { ar: "موت", en: "mawt (death)" }, root: "موت", lemmas: ["مَوْت"] },
    ],
  },
  {
    id: "bahr-barr",
    claim: { ar: "«البحر» ٣٢ مرة و«البر» ١٣ مرة، بنسبة الماء إلى اليابسة", en: "«Sea» 32 times and «land» 13 times, the ratio of water to land" },
    number: 32,
    terms: [{ label: { ar: "بحر", en: "bahr (sea)" }, root: "بحر", lemmas: ["بَحْر"] }],
    note: {
      ar: "لفظ «البَرّ» في المدونة مدخل واحد يجمع «اليابسة» و«البَرّ الرحيم» و«الأبرار»، فلا يمكن عدّه بمعنى اليابسة وحده دون قراءة كل موضع.",
      en: "In the corpus «barr» is one entry covering «dry land», «the Kind One» and «the righteous», so «land» alone cannot be counted without reading every occurrence.",
    },
  },
];

const isSingular = (n?: { en: string }) => !n || n.en === "singular";

function stemOf(word: ParsedWord, root: string) {
  return word.segments.find((s) => s.root === root && !s.isPrefix && !s.isSuffix) ?? word.segments.find((s) => s.root === root);
}

function counts(term: ClaimTerm, word: ParsedWord): Record<Method, boolean> {
  const st = stemOf(word, term.root);
  if (!st) return { bare: false, singular: false, lemma: false, root: false };
  const lemma =
    !!st.lemma && term.lemmas.includes(st.lemma) && (!term.pos || term.pos.includes(st.pos)) && (!term.feminine || st.gender?.en === "feminine");
  const singular = lemma && isSingular(st.number);
  const suffix = word.segments.some((s) => s.isSuffix);
  return { bare: singular && !suffix, singular, lemma, root: true };
}

export type TermCount = { term: ClaimTerm; counts: Record<Method, number> };
export type Verdict = "consistent" | "mixed" | "none";
export type ClaimResult = {
  claim: Claim;
  terms: TermCount[];
  /** Rules under which EVERY word in the claim reaches the claimed number. */
  consistent: Method[];
  verdict: Verdict;
};

export async function countTerm(term: ClaimTerm): Promise<TermCount> {
  const entry = (await getRootIndex())[term.root];
  const c: Record<Method, number> = { bare: 0, singular: 0, lemma: 0, root: 0 };
  for (const l of entry?.locs ?? []) {
    const [s, a, w] = l.split(":").map(Number);
    const word = (await getVerses(s))[a - 1]?.words[w - 1];
    if (!word) continue;
    const hit = counts(term, word);
    for (const m of METHODS) if (hit[m]) c[m]++;
  }
  return { term, counts: c };
}

export async function checkClaim(claim: Claim): Promise<ClaimResult> {
  const terms = await Promise.all(claim.terms.map(countTerm));
  const consistent = METHODS.filter((m) => terms.every((t) => t.counts[m] === claim.number));
  const each = terms.every((t) => METHODS.some((m) => t.counts[m] === claim.number));
  return { claim, terms, consistent, verdict: consistent.length ? "consistent" : each ? "mixed" : "none" };
}

let claimsCache: Promise<ClaimResult[]> | null = null;
export const checkAllClaims = () => (claimsCache ??= Promise.all(CLAIMS.map(checkClaim)));

/* ------------------------------------------------------------------ corpus-wide passes */

type LemmaCount = { lemma: string; root: string | null; count: number; first: string };

let lemmaCache: Promise<LemmaCount[]> | null = null;
/** Every dictionary entry (lemma of a noun or verb stem) with its total count and first verse. */
export function getLemmaCounts(): Promise<LemmaCount[]> {
  return (lemmaCache ??= (async () => {
    const map = new Map<string, LemmaCount>();
    for (let s = 1; s <= (await getSurahs()).length; s++) {
      for (const v of await getVerses(s)) {
        for (const w of v.words) {
          const st = w.stem;
          if (!st?.lemma || (st.coarse !== "N" && st.coarse !== "V")) continue;
          const key = `${st.lemma}|${st.root ?? ""}`;
          const e = map.get(key) ?? map.set(key, { lemma: st.lemma, root: st.root ?? null, count: 0, first: v.key }).get(key)!;
          e.count++;
        }
      }
    }
    return [...map.values()];
  })());
}

export type BaseRate = { lemmas: number; equalPairs: number; atNumber: Record<number, number> };

/**
 * How often do two different words share a count by chance? Over every entry that occurs
 * at least `min` times: the number of pairs with identical totals, and how many entries
 * sit exactly on each claimed number.
 */
export async function getBaseRate(numbers: number[], min = 10): Promise<BaseRate> {
  const all = (await getLemmaCounts()).filter((l) => l.count >= min);
  const byCount = new Map<number, number>();
  for (const l of all) byCount.set(l.count, (byCount.get(l.count) ?? 0) + 1);
  let equalPairs = 0;
  for (const k of byCount.values()) equalPairs += (k * (k - 1)) / 2;
  const atNumber: Record<number, number> = {};
  for (const n of numbers) atNumber[n] = byCount.get(n) ?? 0;
  return { lemmas: all.length, equalPairs, atNumber };
}

export type Unique = { roots: { root: string; key: string }[]; lemmas: number };

/** Roots that occur once in the whole Quran (one word, one verse), and the number of once-only entries. */
export async function getUnique(): Promise<Unique> {
  const idx = await getRootIndex();
  const roots = Object.entries(idx)
    .filter(([, e]) => e.locs.length === 1)
    .map(([root, e]) => ({ root, key: e.locs[0].split(":").slice(0, 2).join(":") }))
    .sort((a, b) => {
      const [as, aa] = a.key.split(":").map(Number);
      const [bs, ba] = b.key.split(":").map(Number);
      return as - bs || aa - ba;
    });
  const lemmas = (await getLemmaCounts()).filter((l) => l.count === 1).length;
  return { roots, lemmas };
}

/* ------------------------------------------------------------------ disjointed letters */

/**
 * Letters are counted on the Tanzil text with marks removed. Alif with or without hamza
 * (ا أ إ آ ٱ) counts as alif; ة is not ه and ى is not ي; a bare hamza is not counted.
 * Any other rule gives other numbers, which is why the rule is printed on the page.
 */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
export function letterCounts(text: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ch of text.replace(MARKS, "").replace(/[\u0671\u0622\u0623\u0625]/g, "\u0627")) {
    if (ch < "\u0628" && ch !== "\u0627") continue; // hamza and its seats other than alif; spaces
    if (ch > "\u064A") continue;
    m.set(ch, (m.get(ch) ?? 0) + 1);
  }
  return m;
}

export type InitialCase = { surah: number; opening: string; letter: string; here: number; total: number; share: number; baseline: number; ratio: number };

let initialsCache: Promise<{ cases: InitialCase[]; surahs: number }> | null = null;

/** For each surah that opens with disjointed letters: how frequent each of those letters is in it, against the whole Quran. */
export function getInitials() {
  return (initialsCache ??= (async () => {
    const n = (await getSurahs()).length;
    const quran = new Map<string, number>();
    const per: { surah: number; opening: string[]; letters: Map<string, number> }[] = [];
    for (let s = 1; s <= n; s++) {
      const verses = await getVerses(s);
      const letters = new Map<string, number>();
      for (const v of verses) for (const [k, c] of letterCounts(v.text)) letters.set(k, (letters.get(k) ?? 0) + c);
      for (const [k, c] of letters) quran.set(k, (quran.get(k) ?? 0) + c);
      const opening = verses
        .slice(0, 2)
        .flatMap((v) => v.words.filter((w) => w.stem?.pos === "INL").map((w) => w.text));
      if (opening.length) per.push({ surah: s, opening, letters });
    }
    const qTotal = [...quran.values()].reduce((a, b) => a + b, 0);
    const cases: InitialCase[] = [];
    for (const p of per) {
      const total = [...p.letters.values()].reduce((a, b) => a + b, 0);
      const distinct = [...new Set([...letterCounts(p.opening.join("")).keys()])];
      for (const letter of distinct) {
        const here = p.letters.get(letter) ?? 0;
        const share = here / total;
        const baseline = (quran.get(letter) ?? 0) / qTotal;
        cases.push({ surah: p.surah, opening: p.opening.join(" "), letter, here, total, share, baseline, ratio: share / baseline });
      }
    }
    return { cases, surahs: per.length };
  })());
}
