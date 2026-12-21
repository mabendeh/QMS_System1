import "server-only";
import { normalizeArabic } from "./arabic";
import { getSurahs, getVerses } from "./data";

/**
 * Divine laws and promises (السنن والوعود الإلهية): verses in which God binds Himself, states a
 * promise or a constant way (sunna), ties a result to a condition, or names whom He is with or
 * loves. Found by exact phrases of the text, listed below, so every entry can be checked: the
 * matched words are highlighted. Which verses carry a promise is read from the wording; what the
 * promise covers (this world or the next, everyone or the messengers and their followers) is the
 * commentators' question, and the page sends the reader to their texts for it.
 */
export const PROMISE_KINDS = ["binding", "promise", "sunna", "condition", "company", "love", "unloved"] as const;
export type PromiseKind = (typeof PROMISE_KINDS)[number];

export const PROMISE_LABEL: Record<PromiseKind, { ar: string; en: string; hint: { ar: string; en: string } }> = {
  binding: { ar: "ما أوجبه الله على نفسه", en: "What God binds Himself to", hint: { ar: "«حَقًّا عَلَيْنَا»، «كَتَبَ عَلَىٰ نَفْسِهِ»", en: "«a duty upon Us», «He has written upon Himself»" } },
  promise: { ar: "وعد الله", en: "God's promise", hint: { ar: "«وَعْدَ اللَّهِ»، «لَا يُخْلِفُ الْمِيعَادَ»", en: "«the promise of God», «He does not break the promise»" } },
  sunna: { ar: "سنن الله الثابتة", en: "God's constant ways", hint: { ar: "«سُنَّةَ اللَّهِ»، «لَا يُغَيِّرُ مَا بِقَوْمٍ»", en: "«the way of God», «He does not change a people's condition»" } },
  condition: { ar: "شرط ووعد", en: "Condition and result", hint: { ar: "«إِن تَنصُرُوا اللَّهَ يَنصُرْكُمْ»، «لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ»", en: "«if you support God, He will support you», «if you are grateful, I will increase you»" } },
  company: { ar: "مع مَن يكون الله", en: "Whom God is with", hint: { ar: "«إِنَّ اللَّهَ مَعَ …»", en: "«God is with …»" } },
  love: { ar: "مَن يحبهم الله", en: "Whom God loves", hint: { ar: "«إِنَّ اللَّهَ يُحِبُّ …»", en: "«God loves …»" } },
  unloved: { ar: "مَن لا يحبهم الله", en: "Whom God does not love", hint: { ar: "«إِنَّ اللَّهَ لَا يُحِبُّ …»", en: "«God does not love …»" } },
};

/** Phrases on the normalized text (no marks; ة→ه, ى→ي, hamza seats unified). */
const PATTERNS: { kind: PromiseKind; re: RegExp }[] = [
  { kind: "binding", re: /حقا علينا [^ ]+( [^ ]+)?/ },
  { kind: "binding", re: /كتب (ربكم )?علي نفسه الرحمه/ },
  { kind: "promise", re: /وعد الله( [^ ]+)?/ },
  { kind: "promise", re: /(لا|لن) يخلف (الله )?(الميعاد|وعده)/ },
  { kind: "sunna", re: /سن(ه|ت) (الله|الاولين|من قد ارسلنا)( [^ ]+){0,2}/ },
  { kind: "sunna", re: /لسن(ه|ت) الله (تبديلا|تحويلا)/ },
  { kind: "sunna", re: /لا يغير ما بقوم حتي يغيروا ما بانفسهم/ },
  { kind: "condition", re: /ان تنصروا الله ينصركم/ },
  { kind: "condition", re: /لين شكرتم لازيدنكم/ },
  { kind: "condition", re: /(من|ومن) يتق الله يجعل له [^ ]+/ },
  { kind: "condition", re: /(من|ومن) يتوكل علي الله فهو حسبه/ },
  { kind: "condition", re: /ان تتقوا الله يجعل لكم [^ ]+/ },
  { kind: "condition", re: /استغفروا ربكم( [^ ]+){0,3} يرسل/ },
  { kind: "condition", re: /لو ان اهل القري امنوا واتقوا لفتحنا/ },
  { kind: "condition", re: /فاذكروني اذكركم/ },
  { kind: "condition", re: /ان يعلم الله في قلوبكم خيرا يوتكم خيرا/ },
  { kind: "condition", re: /(من|ومن) يومن بالله يهد قلبه/ },
  { kind: "condition", re: /من عمل صالحا من ذكر او انثي وهو مومن فلنحيينه/ },
  { kind: "company", re: /(ان الله|والله|فان الله) مع (الذين [^ ]+|من [^ ]+( [^ ]+)?|كل [^ ]+( [^ ]+)?|[^ ]+)/ },
  { kind: "love", re: /(ان الله|والله|فان الله|الله) يحب (الذين [^ ]+|من [^ ]+( [^ ]+)?|كل [^ ]+( [^ ]+)?|[^ ]+)/ },
  { kind: "unloved", re: /(ان الله|والله|فان الله|الله) لا يحب (الذين [^ ]+|من [^ ]+( [^ ]+)?|كل [^ ]+( [^ ]+)?|[^ ]+)/ },
];

export type PromiseVerse = { key: string; surah: number; ayah: number; text: string; words: string[]; kinds: PromiseKind[]; marked: number[]; phrases: string[]; qualities: string[] };

/** Map a match on the normalized joined text back to the words it covers. */
function wordsIn(norms: string[], start: number, end: number): number[] {
  const out: number[] = [];
  let pos = 0;
  norms.forEach((w, i) => {
    const a = pos, b = pos + w.length;
    if (b > start && a < end) out.push(i);
    pos = b + 1;
  });
  return out;
}

let cache: Promise<PromiseVerse[]> | null = null;
export function getPromises(): Promise<PromiseVerse[]> {
  return (cache ??= (async () => {
    const out: PromiseVerse[] = [];
    for (const s of await getSurahs()) {
      for (const v of await getVerses(s.number)) {
        const words = v.tanzilWords ?? v.words.map((w) => w.text);
        const norms = words.map((w) => normalizeArabic(w).replace(/ /g, ""));
        const joined = norms.join(" ");
        const kinds = new Set<PromiseKind>();
        const marked = new Set<number>();
        const phrases: string[] = [];
        const qualities: string[] = [];
        for (const p of PATTERNS) {
          const m = p.re.exec(joined);
          if (!m) continue;
          kinds.add(p.kind);
          const idx = wordsIn(norms, m.index, m.index + m[0].length);
          idx.forEach((i) => marked.add(i));
          phrases.push(idx.map((i) => words[i]).join(" "));
          // The quality is what follows «مع» / «يحب»: the words after the verb or preposition.
          if (p.kind === "company" || p.kind === "love" || p.kind === "unloved") {
            const at = idx.findIndex((i) => /^(مع|يحب)$/.test(norms[i]));
            qualities.push(idx.slice(at + 1).map((i) => words[i]).join(" "));
          }
        }
        if (kinds.size) out.push({ key: v.key, surah: s.number, ayah: v.ayah, text: v.text, words, kinds: [...kinds], marked: [...marked].sort((a, b) => a - b), phrases, qualities });
      }
    }
    return out;
  })());
}

/** Of «God is with / loves / does not love X»: X, normalized, with its verses, most frequent first. */
export function qualitiesOf(list: PromiseVerse[], kind: "company" | "love" | "unloved") {
  const m = new Map<string, { shown: string; keys: string[] }>();
  for (const v of list) {
    if (!v.kinds.includes(kind)) continue;
    const i = v.kinds.filter((k) => k === "company" || k === "love" || k === "unloved").indexOf(kind);
    const q = v.qualities[i] ?? v.qualities[0];
    if (!q) continue;
    const k = normalizeArabic(q).replace(/[ۖۗۚۛۙۘ]/g, "").replace(/^(ال)/, "").trim();
    const e = m.get(k) ?? m.set(k, { shown: q.replace(/[ۖۗۚۛۙۘ]/g, "").trim(), keys: [] }).get(k)!;
    e.keys.push(v.key);
  }
  return [...m.values()].sort((a, b) => b.keys.length - a.keys.length);
}
