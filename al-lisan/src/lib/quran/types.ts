import type { Seg } from "./morphology";

export type SurahMeta = {
  number: number;
  nameAr: string;
  transliteration: string;
  nameEn: string;
  revelation: "meccan" | "medinan";
  verses: number;
  /** Basmala heading as written by Tanzil for this surah; null for Al-Fatihah (where it is verse 1) and At-Tawbah. */
  basmala: string | null;
};

export type RawWord = { n: number; segs: Seg[] };
/** `t`: the verse's Tanzil Uthmani text, verbatim. `words`: Quranic Arabic Corpus segmentation. */
export type RawVerse = { a: number; t: string; words: RawWord[] };

export type RootEntry = { count: number; lemmas: Record<string, number>; locs: string[] };

/** Particle (coarse tag P) keyed by "<POS>|<lemma>". `lemmaFromForm`: the corpus gives no lemma; keyed by written form. */
export type ParticleEntry = {
  pos: string;
  lemma: string;
  lemmaFromForm: boolean;
  count: number;
  forms: Record<string, number>;
  locs: string[];
};
