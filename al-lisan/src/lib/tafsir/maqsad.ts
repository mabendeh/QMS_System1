import "server-only";
import { fetchAyah } from "./fetch";

/**
 * The aim of a surah (مقصود السورة) in al-Biqa'i's Nazm al-Durar (d. 885 AH), the classical
 * work devoted to the coherence of each surah. He opens every surah with «مقصودها …»; that
 * sentence is extracted verbatim from his comment on the first verse.
 */
export const BIQAI = { slug: "nazam-al-durar-al-biqa-i", title: { ar: "نظم الدرر في تناسب الآيات والسور", en: "Nazm al-Durar" }, author: { ar: "البقاعي", en: "al-Biqa'i" }, died: { ah: 885, ce: 1480 } };

const MARKS = "[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]*";
const MAQSUD = new RegExp(["م", "ق", "ص", "و", "د", "ه", "ا"].join(MARKS) + MARKS, "g");

/** The «مقصودها» passage: from that word to the end of its paragraph, page markers removed, at most `max` characters. */
export function extractMaqsad(text: string, max = 900): string | null {
  const clean = text.replace(/\(p-[^)]*\)/g, "");
  // The statement of the aim, not a passing mention: skip «مقصودها لأن…» or «مقصودها فـ…», which continue an argument.
  const m = [...clean.matchAll(MAQSUD)].find((x) => !/^\s*[لف]/.test(clean.slice(x.index + x[0].length, x.index + x[0].length + 8)));
  if (!m || m.index === undefined) return statedAim(clean, max);
  let rest = clean.slice(m.index);
  const firstBreak = rest.indexOf("\n\n", 40);
  if (firstBreak > 0) {
    // «مقصودها» may stand alone on its line with the aim in the next paragraph.
    const second = rest.indexOf("\n\n", firstBreak + 2);
    rest = rest.slice(0, firstBreak < 60 && second > 0 ? second : firstBreak);
  }
  rest = rest.replace(/\s*\n+\s*/g, " ").trim();
  if (rest.length > max) {
    const cut = rest.lastIndexOf("،", max);
    rest = rest.slice(0, cut > max / 2 ? cut : max) + " …";
  }
  return rest;
}

/**
 * When he names the aim in a sentence instead («… فهو مقصود الفاتحة بالذات»), take that sentence:
 * back to the previous full stop or semicolon (at most 300 characters), on to the next comma.
 */
const STATED = new RegExp(["ف", "ه", "و"].join(MARKS) + MARKS + " " + ["م", "ق", "ص", "و", "د"].join(MARKS) + MARKS + " (ال)?(سورة|" + "[\\u0621-\\u064A]+)");
function statedAim(clean: string, max: number): string | null {
  const m = STATED.exec(clean);
  if (!m) return null;
  const before = clean.slice(Math.max(0, m.index - 300), m.index);
  const b = Math.max(before.lastIndexOf("."), before.lastIndexOf("؛"), before.lastIndexOf("\n"));
  const start = b >= 0 ? m.index - before.length + b + 1 : Math.max(0, m.index - 300);
  const comma = clean.indexOf("،", m.index + m[0].length);
  const end = comma > 0 && comma - start <= max ? comma : Math.min(clean.length, start + max);
  return (b < 0 ? "… " : "") + clean.slice(start, end).replace(/\s*\n+\s*/g, " ").trim();
}

const cache = new Map<number, Promise<string | null>>();
export function getSurahMaqsad(surah: number): Promise<string | null> {
  if (!cache.has(surah)) cache.set(surah, fetchAyah(BIQAI.slug, surah, 1).then((t) => (t ? extractMaqsad(t) : null)));
  return cache.get(surah)!;
}
