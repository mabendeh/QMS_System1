import "server-only";
import { stripDiacritics } from "./arabic";
import { getRootIndex, getSurahs, getVerses } from "./data";

/**
 * Life topics → the verses that speak of them.
 *
 * A topic is defined by the Quran's own vocabulary for it (roots, sometimes narrowed to
 * lemmas), and its verses are every verse that uses those words, counted from the corpus.
 * Nothing is matched by an editor's choice or by a model: a verse is listed because the word
 * is in it, and the matched words are shown so the reader can judge relevance.
 */

export type Bi = { ar: string; en: string };
export type TopicTerm = { root: string; lemmas?: string[] };
export type Topic = { id: string; label: Bi; icon: string; blurb: Bi; group: "heart" | "people" | "life" | "faith"; terms: TopicTerm[] };

export const TOPIC_GROUPS: Record<Topic["group"], Bi> = {
  heart: { ar: "النفس والقلب", en: "Heart and self" },
  people: { ar: "الأسرة والناس", en: "Family and people" },
  life: { ar: "المعيشة والعمل", en: "Living and work" },
  faith: { ar: "العبادة والصلة بالله", en: "Worship and nearness to God" },
};

export const TOPICS: Topic[] = [
  { id: "patience", group: "heart", icon: "⛰", label: { ar: "الصبر", en: "Patience" }, blurb: { ar: "حين تشتد الأمور", en: "When things get hard" }, terms: [{ root: "صبر" }] },
  { id: "grief", group: "heart", icon: "☁", label: { ar: "الحزن والهمّ", en: "Grief and sorrow" }, blurb: { ar: "«لا تحزن»", en: "«Do not grieve»" }, terms: [{ root: "حزن" }, { root: "همم" }] },
  { id: "fear", group: "heart", icon: "◌", label: { ar: "الخوف والقلق", en: "Fear and anxiety" }, blurb: { ar: "الطمأنينة بعد الخوف", en: "Calm after fear" }, terms: [{ root: "خوف" }, { root: "طمأن" }] },
  { id: "hope", group: "heart", icon: "☀", label: { ar: "الأمل وعدم اليأس", en: "Hope, not despair" }, blurb: { ar: "«لا تيأسوا»", en: "«Do not despair»" }, terms: [{ root: "يأس" }, { root: "قنط" }, { root: "رجو" }] },
  { id: "gratitude", group: "heart", icon: "✦", label: { ar: "الشكر", en: "Gratitude" }, blurb: { ar: "«لئن شكرتم لأزيدنكم»", en: "«If you are grateful, I will increase you»" }, terms: [{ root: "شكر" }] },
  { id: "anger", group: "heart", icon: "◆", label: { ar: "الغضب والعفو", en: "Anger and forgiving" }, blurb: { ar: "كظم الغيظ والعفو", en: "Restraining anger, pardoning" }, terms: [{ root: "غيظ" }, { root: "عفو" }, { root: "صفح" }] },
  { id: "envy", group: "heart", icon: "◐", label: { ar: "الحسد", en: "Envy" }, blurb: { ar: "ومن شر حاسد", en: "The harm of the envier" }, terms: [{ root: "حسد" }] },
  { id: "parents", group: "people", icon: "♡", label: { ar: "الوالدان", en: "Parents" }, blurb: { ar: "«وبالوالدين إحساناً»", en: "«And to parents, goodness»" }, terms: [{ root: "ولد", lemmas: ["والِد", "والِدَة", "والِدَي"] }] },
  { id: "marriage", group: "people", icon: "∞", label: { ar: "الزواج", en: "Marriage" }, blurb: { ar: "مودة ورحمة", en: "Affection and mercy" }, terms: [{ root: "نكح" }, { root: "زوج" }] },
  { id: "children", group: "people", icon: "✿", label: { ar: "الأبناء", en: "Children" }, blurb: { ar: "زينة الحياة وأمانتها", en: "Adornment and trust" }, terms: [{ root: "بني", lemmas: ["ابْن", "ابْنَت", "بِنْت"] }, { root: "ذرر", lemmas: ["ذُرِّيَّة"] }] },
  { id: "orphans", group: "people", icon: "☂", label: { ar: "اليتيم والمسكين", en: "Orphans and the poor" }, blurb: { ar: "حق الضعيف", en: "The right of the weak" }, terms: [{ root: "يتم" }, { root: "سكن", lemmas: ["مِسْكِين"] }] },
  { id: "justice", group: "people", icon: "⚖", label: { ar: "العدل", en: "Justice" }, blurb: { ar: "ولو على أنفسكم", en: "Even against yourselves" }, terms: [{ root: "عدل" }, { root: "قسط" }] },
  { id: "honesty", group: "people", icon: "✓", label: { ar: "الصدق والأمانة", en: "Honesty and trust" }, blurb: { ar: "«كونوا مع الصادقين»", en: "«Be with the truthful»" }, terms: [{ root: "صدق" }, { root: "أمن", lemmas: ["أَمانَة", "أَمانَت"] }] },
  { id: "wealth", group: "life", icon: "◈", label: { ar: "الرزق والمال", en: "Provision and wealth" }, blurb: { ar: "من يرزق ومن يُنفق", en: "Who provides, who spends" }, terms: [{ root: "رزق" }, { root: "مول" }] },
  { id: "spending", group: "life", icon: "↻", label: { ar: "الإنفاق والصدقة", en: "Giving and charity" }, blurb: { ar: "كمثل حبة أنبتت سبع سنابل", en: "Like a grain that grows seven ears" }, terms: [{ root: "نفق", lemmas: ["أَنفَقَ", "نَفَقَة", "إِنفاق"] }, { root: "صدق", lemmas: ["صَدَقَة", "تَصَدَّقَ", "مُتَصَدِّق"] }] },
  { id: "work", group: "life", icon: "⚒", label: { ar: "العمل والسعي", en: "Work and effort" }, blurb: { ar: "«وأن ليس للإنسان إلا ما سعى»", en: "«Man has only what he strives for»" }, terms: [{ root: "سعي" }, { root: "كسب" }] },
  { id: "health", group: "life", icon: "✚", label: { ar: "المرض والشفاء", en: "Illness and healing" }, blurb: { ar: "«وإذا مرضت فهو يشفين»", en: "«When I am ill, He heals me»" }, terms: [{ root: "مرض" }, { root: "شفي" }] },
  { id: "food", group: "life", icon: "❦", label: { ar: "الطعام والشراب", en: "Food and drink" }, blurb: { ar: "كلوا واشربوا ولا تسرفوا", en: "Eat and drink, without excess" }, terms: [{ root: "طعم" }, { root: "شرب" }] },
  { id: "knowledge", group: "life", icon: "✎", label: { ar: "التفكر والعقل", en: "Reflection and reason" }, blurb: { ar: "«أفلا تعقلون»", en: "«Will you not reason?»" }, terms: [{ root: "فكر" }, { root: "عقل" }, { root: "دبر", lemmas: ["يَتَدَبَّرُ"] }] },
  { id: "death", group: "life", icon: "☾", label: { ar: "الموت والفقد", en: "Death and loss" }, blurb: { ar: "كل نفس ذائقة الموت", en: "Every soul shall taste death" }, terms: [{ root: "موت", lemmas: ["مَوْت", "ماتَ"] }] },
  { id: "repentance", group: "faith", icon: "↺", label: { ar: "التوبة والمغفرة", en: "Repentance and forgiveness" }, blurb: { ar: "«لا تقنطوا من رحمة الله»", en: "«Do not despair of God's mercy»" }, terms: [{ root: "توب" }, { root: "غفر" }] },
  { id: "prayer", group: "faith", icon: "◠", label: { ar: "الدعاء", en: "Supplication" }, blurb: { ar: "«ادعوني أستجب لكم»", en: "«Call on Me, I will answer you»" }, terms: [{ root: "دعو", lemmas: ["دَعا", "دُعاء"] }, { root: "جوب", lemmas: ["اسْتَجابَ"] }] },
  { id: "trust", group: "faith", icon: "⚓", label: { ar: "التوكل", en: "Reliance on God" }, blurb: { ar: "«ومن يتوكل على الله فهو حسبه»", en: "«Whoever relies on God, He suffices»" }, terms: [{ root: "وكل" }] },
  { id: "mercy", group: "faith", icon: "❁", label: { ar: "الرحمة", en: "Mercy" }, blurb: { ar: "وسعت كل شيء", en: "It encompasses everything" }, terms: [{ root: "رحم", lemmas: ["رَحْمَة", "رَحِمَ", "رَحِيم", "أَرْحَم", "راحِم", "مَرْحَمَة"] }] },
];

export type TopicVerse = { key: string; surah: number; ayah: number; text: string; words: { text: string; hit: boolean }[]; hits: number };
export type TopicResult = { topic: Topic; verses: TopicVerse[]; meccan: number; medinan: number; words: number; topSurahs: { surah: number; count: number }[] };

/** Lemmas are compared without marks: the corpus does not always order shadda and vowel the same way. */
export const sameLemma = (a: string, b: string) => stripDiacritics(a) === stripDiacritics(b);
const matches = (t: TopicTerm, root?: string, lemma?: string) => root === t.root && (!t.lemmas || (!!lemma && t.lemmas.some((l) => sameLemma(l, lemma))));

const cache = new Map<string, Promise<TopicResult>>();

export function getTopic(id: string): Promise<TopicResult> | null {
  const topic = TOPICS.find((t) => t.id === id);
  if (!topic) return null;
  if (!cache.has(id)) cache.set(id, build(topic));
  return cache.get(id)!;
}

async function build(topic: Topic): Promise<TopicResult> {
  const idx = await getRootIndex();
  const keys = new Set<string>();
  for (const t of topic.terms) for (const l of idx[t.root]?.locs ?? []) keys.add(l.split(":").slice(0, 2).join(":"));
  const surahs = await getSurahs();
  const verses: TopicVerse[] = [];
  let words = 0;
  for (const key of [...keys].sort((a, b) => {
    const [as, aa] = a.split(":").map(Number);
    const [bs, ba] = b.split(":").map(Number);
    return as - bs || aa - ba;
  })) {
    const [s, a] = key.split(":").map(Number);
    const v = (await getVerses(s))[a - 1];
    if (!v) continue;
    const ws = v.words.map((w, i) => ({ text: v.tanzilWords?.[i] ?? w.text, hit: topic.terms.some((t) => matches(t, w.root, w.lemma)) }));
    const hits = ws.filter((w) => w.hit).length;
    if (!hits) continue;
    words += hits;
    verses.push({ key, surah: s, ayah: a, text: v.text, words: ws, hits });
  }
  const bySurah = new Map<number, number>();
  for (const v of verses) bySurah.set(v.surah, (bySurah.get(v.surah) ?? 0) + 1);
  const meccan = verses.filter((v) => surahs[v.surah - 1].revelation === "meccan").length;
  return {
    topic,
    verses,
    meccan,
    medinan: verses.length - meccan,
    words,
    topSurahs: [...bySurah].map(([surah, count]) => ({ surah, count })).sort((x, y) => y.count - x.count || x.surah - y.surah).slice(0, 5),
  };
}
