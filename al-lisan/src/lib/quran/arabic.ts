/**
 * Arabic text normalization used ONLY for search matching. The Quranic text that is
 * displayed is never altered.
 */

// Harakat, tanwin, shadda, sukun, Quranic annotation marks, superscript alif, tatweel.
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function stripDiacritics(s: string): string {
  return s.replace(DIACRITICS, "");
}

/** Loose normalization: strip marks, unify alif/hamza forms, ta marbuta and alif maqsura. */
export function normalizeArabic(s: string): string {
  return stripDiacritics(s)
    .replace(/[\u0671\u0622\u0623\u0625]/g, "\u0627") // ٱ آ أ إ -> ا
    .replace(/\u0624/g, "\u0648") // ؤ -> و
    .replace(/\u0626/g, "\u064A") // ئ -> ي
    .replace(/\u0649/g, "\u064A") // ى -> ي
    .replace(/\u0629/g, "\u0647") // ة -> ه
    .replace(/\u0621/g, "") // standalone hamza
    .replace(/\s+/g, " ")
    .trim();
}

export const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

/** Convert Western digits to Arabic-Indic digits for display in the Arabic UI. */
export function toArabicDigits(n: number | string): string {
  return String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}
