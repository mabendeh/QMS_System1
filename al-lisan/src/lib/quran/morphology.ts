/**
 * Parses Quranic Arabic Corpus (v0.4) morphological features into structured,
 * bilingual data. The terminology mapping follows the corpus tagset documentation
 * (https://corpus.quran.com/documentation/tagset.jsp). This module only *labels*
 * what the corpus states; it never infers meanings.
 */

export type Coarse = "N" | "V" | "P";
export type Seg = [form: string, tag: Coarse | string, features: string];

export type Term = { ar: string; en: string };

/** Part-of-speech tags that may appear in the feature list. */
export const POS: Record<string, Term> = {
  N: { ar: "اسم", en: "Noun" },
  PN: { ar: "اسم علم", en: "Proper noun" },
  ADJ: { ar: "صفة", en: "Adjective" },
  IMPN: { ar: "اسم فعل أمر", en: "Imperative verbal noun" },
  NV: { ar: "اسم فعل", en: "Verbal noun (ism fiʿl)" },
  PRON: { ar: "ضمير", en: "Personal pronoun" },
  DEM: { ar: "اسم إشارة", en: "Demonstrative pronoun" },
  REL: { ar: "اسم موصول", en: "Relative pronoun" },
  T: { ar: "ظرف زمان", en: "Time adverb" },
  LOC: { ar: "ظرف مكان", en: "Location adverb" },
  V: { ar: "فعل", en: "Verb" },
  P: { ar: "حرف جر", en: "Preposition" },
  EMPH: { ar: "لام التوكيد", en: "Emphatic lām" },
  PRP: { ar: "لام التعليل", en: "Purpose lām" },
  CONJ: { ar: "حرف عطف", en: "Coordinating conjunction" },
  SUB: { ar: "حرف مصدري", en: "Subordinating conjunction" },
  NEG: { ar: "حرف نفي", en: "Negative particle" },
  CERT: { ar: "حرف تحقيق", en: "Particle of certainty" },
  CAUS: { ar: "حرف سببية", en: "Particle of cause" },
  COND: { ar: "أداة شرط", en: "Conditional particle" },
  INTG: { ar: "أداة استفهام", en: "Interrogative particle" },
  VOC: { ar: "حرف نداء", en: "Vocative particle" },
  FUT: { ar: "حرف استقبال", en: "Future particle" },
  PRO: { ar: "حرف نهي", en: "Prohibition particle" },
  REM: { ar: "حرف استئنافية", en: "Resumption particle" },
  RSLT: { ar: "حرف واقع في جواب الشرط", en: "Result particle" },
  CIRC: { ar: "حرف حال", en: "Circumstantial particle" },
  COM: { ar: "واو المعية", en: "Comitative particle" },
  EXP: { ar: "أداة استثناء", en: "Exceptive particle" },
  RES: { ar: "أداة حصر", en: "Restriction particle" },
  RET: { ar: "حرف إضراب", en: "Retraction particle" },
  AMD: { ar: "حرف استدراك", en: "Amendment particle" },
  ANS: { ar: "حرف جواب", en: "Answer particle" },
  AVR: { ar: "حرف ردع", en: "Aversion particle" },
  EXH: { ar: "حرف تحضيض", en: "Exhortation particle" },
  EXL: { ar: "حرف تفصيل", en: "Explanation particle" },
  INC: { ar: "حرف ابتداء", en: "Inceptive particle" },
  INT: { ar: "حرف تفسير", en: "Particle of interpretation" },
  PREV: { ar: "حرف كاف", en: "Preventive particle" },
  SUP: { ar: "حرف زائد", en: "Supplemental particle" },
  SUR: { ar: "حرف فجاءة", en: "Surprise particle" },
  EQ: { ar: "حرف تسوية", en: "Equalization particle" },
  INL: { ar: "حروف مقطعة", en: "Quranic initials" },
  DET: { ar: "أداة تعريف", en: "Determiner (al-)" },
  ATT: { ar: "حرف تنبيه", en: "Attention particle" },
  DIST: { ar: "لام البعد", en: "Distance marker" },
  ADDR: { ar: "حرف خطاب", en: "Addressee marker" },
};

/** On particles, "IMPV" is the imperative particle (لام الأمر), not the imperative aspect. */
const IMPV_PARTICLE: Term = { ar: "حرف أمر", en: "Imperative particle" };

/** "ACC" is a case on nouns but the accusative particle (إنّ وأخواتها) on particles. */
const ACC_PARTICLE: Term = { ar: "حرف نصب", en: "Accusative particle" };

export const FEATURES: Record<string, Term> = {
  PERF: { ar: "فعل ماض", en: "Perfect verb" },
  IMPF: { ar: "فعل مضارع", en: "Imperfect verb" },
  IMPV: { ar: "فعل أمر", en: "Imperative verb" },
  PASS: { ar: "مبني للمجهول", en: "Passive voice" },
  ACT_PCPL: { ar: "اسم فاعل", en: "Active participle" },
  PASS_PCPL: { ar: "اسم مفعول", en: "Passive participle" },
  VN: { ar: "مصدر", en: "Verbal noun" },
  NOM: { ar: "مرفوع", en: "Nominative" },
  ACC: { ar: "منصوب", en: "Accusative" },
  GEN: { ar: "مجرور", en: "Genitive" },
  INDEF: { ar: "نكرة", en: "Indefinite" },
  PREF: { ar: "سابقة", en: "Prefix" },
  SUFF: { ar: "لاحقة", en: "Suffix" },
};

export const MOOD: Record<string, Term> = {
  IND: { ar: "مرفوع", en: "Indicative" },
  SUBJ: { ar: "منصوب", en: "Subjunctive" },
  JUS: { ar: "مجزوم", en: "Jussive" },
};

export const VERB_FORMS: Record<string, { roman: string; pattern: string }> = {
  "1": { roman: "I", pattern: "فَعَلَ" },
  "2": { roman: "II", pattern: "فَعَّلَ" },
  "3": { roman: "III", pattern: "فَاعَلَ" },
  "4": { roman: "IV", pattern: "أَفْعَلَ" },
  "5": { roman: "V", pattern: "تَفَعَّلَ" },
  "6": { roman: "VI", pattern: "تَفَاعَلَ" },
  "7": { roman: "VII", pattern: "اِنْفَعَلَ" },
  "8": { roman: "VIII", pattern: "اِفْتَعَلَ" },
  "9": { roman: "IX", pattern: "اِفْعَلَّ" },
  "10": { roman: "X", pattern: "اِسْتَفْعَلَ" },
  "11": { roman: "XI", pattern: "اِفْعَالَّ" },
  "12": { roman: "XII", pattern: "اِفْعَوْعَلَ" },
};

const PERSON: Record<string, Term> = {
  "1": { ar: "متكلم", en: "1st person" },
  "2": { ar: "مخاطب", en: "2nd person" },
  "3": { ar: "غائب", en: "3rd person" },
};
const GENDER: Record<string, Term> = {
  M: { ar: "مذكر", en: "masculine" },
  F: { ar: "مؤنث", en: "feminine" },
};
const NUMBER: Record<string, Term> = {
  S: { ar: "مفرد", en: "singular" },
  D: { ar: "مثنى", en: "dual" },
  P: { ar: "جمع", en: "plural" },
};

const PGN_RE = /^([123])?([MF])?([SDP])$/;

export type ParsedSegment = {
  form: string;
  coarse: Coarse;
  pos: string; // primary POS tag
  posTerm: Term;
  root?: string;
  lemma?: string;
  verbForm?: { n: string; roman: string; pattern: string };
  aspect?: Term;
  voice?: Term;
  mood?: Term;
  case?: Term;
  derivation?: Term; // participle / verbal noun
  person?: Term;
  gender?: Term;
  number?: Term;
  indefinite: boolean;
  isPrefix: boolean;
  isSuffix: boolean;
  family?: string; // e.g. "إِنّ" for sisters of inna, "كان" for sisters of kāna
  raw: string;
  /** Feature codes the glossary does not cover; shown raw so nothing is hidden. */
  unknown: string[];
};

export function parseSegment([form, tag, features]: Seg): ParsedSegment {
  const coarse = (["N", "V", "P"].includes(tag) ? tag : "N") as Coarse;
  const feats = features ? features.split("|").filter(Boolean) : [];
  const seg: ParsedSegment = {
    form,
    coarse,
    pos: coarse,
    posTerm: POS[coarse],
    indefinite: false,
    isPrefix: false,
    isSuffix: false,
    raw: features,
    unknown: [],
  };
  let posSet = false;
  const setPos = (code: string, term: Term) => {
    if (posSet) return;
    seg.pos = code;
    seg.posTerm = term;
    posSet = true;
  };

  for (const f of feats) {
    if (f.startsWith("ROOT:")) seg.root = f.slice(5);
    else if (f.startsWith("LEM:")) seg.lemma = f.slice(4);
    else if (f.startsWith("VF:")) {
      const n = f.slice(3);
      const vf = VERB_FORMS[n];
      if (vf) seg.verbForm = { n, ...vf };
    } else if (f.startsWith("MOOD:")) seg.mood = MOOD[f.slice(5)];
    else if (f.startsWith("FAM:")) seg.family = f.slice(4);
    else if (f === "PREF") seg.isPrefix = true;
    else if (f === "SUFF") seg.isSuffix = true;
    else if (f === "INDEF") seg.indefinite = true;
    else if (f === "IMPV" && coarse === "P") setPos("IMPV", IMPV_PARTICLE);
    else if (f === "PERF" || f === "IMPF" || f === "IMPV") {
      seg.aspect = FEATURES[f];
      if (coarse === "V") setPos("V", POS.V);
    } else if (f === "PASS") seg.voice = FEATURES.PASS;
    else if (f === "ACT_PCPL" || f === "PASS_PCPL" || f === "VN") seg.derivation = FEATURES[f];
    else if (f === "NOM" || f === "GEN") seg.case = FEATURES[f];
    else if (f === "ACC") {
      if (coarse === "P") setPos("ACC", ACC_PARTICLE);
      else seg.case = FEATURES.ACC;
    } else if (f !== "P" && PGN_RE.test(f)) {
      const [, p, g, n] = f.match(PGN_RE)!;
      if (p) seg.person = PERSON[p];
      if (g) seg.gender = GENDER[g];
      seg.number = NUMBER[n];
    } else if (f === "M" || f === "F") seg.gender = GENDER[f];
    else if (f === "ADJ") setPos("ADJ", POS.ADJ);
    else if (POS[f]) setPos(f, POS[f]);
    else seg.unknown.push(f);
  }
  return seg;
}

export type ParsedWord = {
  location: string;
  text: string;
  segments: ParsedSegment[];
  /** The stem segment: the first segment that is neither prefix nor suffix. */
  stem: ParsedSegment;
  root?: string;
  lemma?: string;
};

export function parseWord(location: string, segs: Seg[]): ParsedWord {
  const segments = segs.map(parseSegment);
  const stem =
    segments.find((s) => !s.isPrefix && !s.isSuffix) ?? segments[segments.length - 1];
  return {
    location,
    text: segs.map((s) => s[0]).join(""),
    segments,
    stem,
    root: segments.find((s) => s.root)?.root,
    lemma: stem.lemma ?? segments.find((s) => s.lemma)?.lemma,
  };
}

/** Root letters rendered with spaces, the conventional way: ق ر أ */
export const spacedRoot = (root: string) => [...root].join(" ");

export function describeSegment(seg: ParsedSegment, locale: "ar" | "en"): string {
  const parts: string[] = [seg.posTerm[locale]];
  if (seg.aspect && seg.pos !== "V") parts.push(seg.aspect[locale]);
  if (seg.aspect && seg.pos === "V") parts[0] = seg.aspect[locale];
  if (seg.voice) parts.push(seg.voice[locale]);
  if (seg.derivation) parts.push(seg.derivation[locale]);
  if (seg.person) parts.push(seg.person[locale]);
  if (seg.gender) parts.push(seg.gender[locale]);
  if (seg.number) parts.push(seg.number[locale]);
  if (seg.case) parts.push(seg.case[locale]);
  if (seg.mood) parts.push(seg.mood[locale]);
  if (seg.indefinite) parts.push(FEATURES.INDEF[locale]);
  return parts.join(locale === "ar" ? "، " : ", ");
}

/** Label for a particle POS tag (coarse tag P), using the particle-specific readings of ACC and IMPV. */
export function particleLabel(pos: string): Term {
  if (pos === "ACC") return ACC_PARTICLE;
  if (pos === "IMPV") return IMPV_PARTICLE;
  return POS[pos] ?? { ar: pos, en: pos };
}
