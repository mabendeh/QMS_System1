/**
 * The tafsirs the platform shows, verbatim, with their author and school.
 *
 * Only classical works whose authors died centuries ago are listed, so the texts themselves
 * are in the public domain. The digital texts come from the open "Tafsir API" collection
 * (MIT-licensed JSON, built from Quranic Universal Library exports), pinned to one release so
 * a text never changes under a citation. Modern works (as-Sa'di, Ibn Ashur's al-Tahrir
 * wa-l-Tanwir, al-Muyassar, al-Mukhtasar) are left out until their rights are checked.
 */
export type Bi = { ar: string; en: string };
export type TafsirKind = "athar" | "language" | "irab" | "rhetoric" | "reason" | "rulings" | "brief";

export type TafsirSource = {
  id: string;
  /** Edition slug in the collection. */
  slug: string;
  title: Bi;
  author: Bi;
  /** Death year, hijri / CE. */
  died: { ah: number; ce: number };
  kind: TafsirKind;
};

export const TAFSIR_RELEASE = "v1.2.3";
export const TAFSIR_COLLECTION_URL = "https://github.com/spa5k/tafsir_api";

export const KIND_LABEL: Record<TafsirKind, Bi> = {
  athar: { ar: "تفسير بالمأثور", en: "Transmitted reports" },
  language: { ar: "لغة ونحو", en: "Language and grammar" },
  irab: { ar: "إعراب", en: "Grammatical analysis (i'rab)" },
  rhetoric: { ar: "بلاغة", en: "Rhetoric" },
  reason: { ar: "تفسير عقلي", en: "Rational exegesis" },
  rulings: { ar: "أحكام", en: "Legal rulings" },
  brief: { ar: "موجز", en: "Concise" },
};

export const TAFSIRS: TafsirSource[] = [
  { id: "jalalayn", slug: "ar-tafsir-al-jalalayn", title: { ar: "تفسير الجلالين", en: "Tafsir al-Jalalayn" }, author: { ar: "المحلي والسيوطي", en: "al-Mahalli and al-Suyuti" }, died: { ah: 911, ce: 1505 }, kind: "brief" },
  { id: "tabari", slug: "ar-tafsir-al-tabari", title: { ar: "جامع البيان", en: "Jami' al-Bayan" }, author: { ar: "الطبري", en: "al-Tabari" }, died: { ah: 310, ce: 923 }, kind: "athar" },
  { id: "ibn-kathir", slug: "ar-tafsir-ibn-kathir", title: { ar: "تفسير القرآن العظيم", en: "Tafsir al-Qur'an al-'Azim" }, author: { ar: "ابن كثير", en: "Ibn Kathir" }, died: { ah: 774, ce: 1373 }, kind: "athar" },
  { id: "baghawi", slug: "ar-tafsir-al-baghawi", title: { ar: "معالم التنزيل", en: "Ma'alim al-Tanzil" }, author: { ar: "البغوي", en: "al-Baghawi" }, died: { ah: 516, ce: 1122 }, kind: "athar" },
  { id: "kashshaf", slug: "al-kashshaf-al-zamakhshari", title: { ar: "الكشاف", en: "al-Kashshaf" }, author: { ar: "الزمخشري", en: "al-Zamakhshari" }, died: { ah: 538, ce: 1144 }, kind: "rhetoric" },
  { id: "bahr", slug: "al-bahr-al-muhit", title: { ar: "البحر المحيط", en: "al-Bahr al-Muhit" }, author: { ar: "أبو حيان الأندلسي", en: "Abu Hayyan al-Andalusi" }, died: { ah: 745, ce: 1344 }, kind: "language" },
  { id: "durr-masun", slug: "al-dur-al-masun-lil-samin-al-halabi", title: { ar: "الدر المصون", en: "al-Durr al-Masun" }, author: { ar: "السمين الحلبي", en: "al-Samin al-Halabi" }, died: { ah: 756, ce: 1355 }, kind: "irab" },
  { id: "razi", slug: "tafsir-al-razi", title: { ar: "مفاتيح الغيب", en: "Mafatih al-Ghayb" }, author: { ar: "فخر الدين الرازي", en: "Fakhr al-Din al-Razi" }, died: { ah: 606, ce: 1210 }, kind: "reason" },
  { id: "qurtubi", slug: "ar-tafseer-al-qurtubi", title: { ar: "الجامع لأحكام القرآن", en: "al-Jami' li-Ahkam al-Qur'an" }, author: { ar: "القرطبي", en: "al-Qurtubi" }, died: { ah: 671, ce: 1273 }, kind: "rulings" },
];

export const getTafsirSource = (id: string) => TAFSIRS.find((t) => t.id === id);
