import type { Seg } from "./morphology";

export type SurahMeta = {
  number: number;
  nameAr: string;
  transliteration: string;
  nameEn: string;
  revelation: "meccan" | "medinan";
  verses: number;
};

export type RawWord = { n: number; segs: Seg[] };
/** `t`: the verse's Tanzil Uthmani text, verbatim. `words`: Quranic Arabic Corpus segmentation. */
export type RawVerse = { a: number; t: string; words: RawWord[] };

export type RootEntry = { count: number; lemmas: Record<string, number>; locs: string[] };
