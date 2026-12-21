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
export type RawVerse = { a: number; words: RawWord[] };

export type RootEntry = { count: number; lemmas: Record<string, number>; locs: string[] };
