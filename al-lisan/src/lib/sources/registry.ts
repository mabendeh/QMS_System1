/**
 * Source registry: every piece of non-Quranic content in the app points to one of
 * these records. Mirrors the `sources` table in supabase/migrations so the same IDs
 * can be stored in the database (see supabase/seed.sql).
 *
 * verification:
 *   integrated  — data is ingested from this source and validated by a script
 *   referenced  — editorial content cites this work; the exact passage must still be
 *                 checked against a printed/critical edition before publication
 *   pending     — planned source; not yet ingested (licensing/access not confirmed)
 */
export type Verification = "integrated" | "referenced" | "pending";

export type SourceRecord = {
  id: string;
  title: { ar: string; en: string };
  author: { ar: string; en: string };
  kind: "quran-text" | "morphology" | "lexicon" | "tafsir" | "grammar" | "hadith" | "metadata";
  url?: string;
  language: string;
  license: string;
  retrieved?: string;
  verification: Verification;
  notes: { ar: string; en: string };
};

export const SOURCES: SourceRecord[] = [
  {
    id: "qac-morphology-0.4",
    title: { ar: "المدونة اللغوية للقرآن الكريم — الصرف (الإصدار 0.4)", en: "Quranic Arabic Corpus — Morphology v0.4" },
    author: { ar: "كايس دوكس، جامعة ليدز", en: "Kais Dukes, University of Leeds" },
    kind: "morphology",
    url: "https://corpus.quran.com",
    language: "ar",
    license: "GNU GPL (attribution required)",
    retrieved: "2026-12-21",
    verification: "integrated",
    notes: {
      ar: "مصدر الجذور والصيغ والوسوم الصرفية لكل كلمة، ومصدر النص المعروض حالياً (مبني على نص التنزيل العثماني). يحتوي على أخطاء وسم نادرة معروفة.",
      en: "Source of roots, lemmas and morphological tags for every word, and of the word text currently displayed (built on the Tanzil Uthmani text). Known to contain occasional tagging errors.",
    },
  },
  {
    id: "surah-metadata",
    title: { ar: "بيانات السور (الأسماء وعدد الآيات)", en: "Surah metadata (names, verse counts)" },
    author: { ar: "حزمة quran-json 3.1.2", en: "quran-json 3.1.2 package" },
    kind: "metadata",
    url: "https://github.com/risan/quran-json",
    language: "ar/en",
    license: "CC BY-SA 4.0",
    retrieved: "2026-12-21",
    verification: "integrated",
    notes: {
      ar: "استُخدمت الأسماء وعدد الآيات فقط، وتمت مطابقة عدد الآيات آلياً مع المدونة اللغوية.",
      en: "Only names and verse counts are used; verse counts are machine-checked against the corpus.",
    },
  },
  {
    id: "tanzil-uthmani",
    title: { ar: "نص التنزيل — الرسم العثماني", en: "Tanzil Quran Text — Uthmani" },
    author: { ar: "مشروع التنزيل", en: "Tanzil Project" },
    kind: "quran-text",
    url: "https://tanzil.net/download/",
    language: "ar",
    license: "CC BY 3.0 (verbatim copying only; attribution required)",
    verification: "integrated",
    retrieved: "2026-12-21",
    notes: {
      ar: "نص الآيات المعروض (الإصدار 1.1) منقول حرفياً دون أي تعديل، ويُتحقق آلياً عند البناء من تطابق ترقيم الآيات (٦٢٣٦ آية) مع المدونة. التحليل الصرفي كلمةً كلمة من المدونة اللغوية.",
      en: "Displayed verse text (v1.1), copied verbatim without modification; the build checks that its numbering (6,236 verses) matches the corpus. Word-by-word analysis comes from the Quranic Arabic Corpus.",
    },
  },
  {
    id: "ibn-faris-maqayis",
    title: { ar: "معجم مقاييس اللغة", en: "Maqāyīs al-Lugha" },
    author: { ar: "أحمد بن فارس (ت ٣٩٥هـ)", en: "Aḥmad ibn Fāris (d. 395 AH)" },
    kind: "lexicon",
    language: "ar",
    license: "Classical work (public domain); a specific edition's typesetting may be copyrighted",
    verification: "referenced",
    notes: {
      ar: "المعاني المعجمية في المثال التطبيقي معروضة بإعادة صياغة، ولم تُنقل نصوص حرفية. يلزم مراجعتها على طبعة محققة.",
      en: "Lexical meanings in the worked example are paraphrased, not quoted. They must be checked against a critical edition.",
    },
  },
  {
    id: "zamakhshari-kashshaf",
    title: { ar: "الكشاف عن حقائق غوامض التنزيل", en: "Al-Kashshāf" },
    author: { ar: "الزمخشري (ت ٥٣٨هـ)", en: "Al-Zamakhsharī (d. 538 AH)" },
    kind: "tafsir",
    language: "ar",
    license: "Classical work (public domain); edition-specific rights may apply",
    verification: "referenced",
    notes: { ar: "مُشار إليه دون اقتباس حرفي.", en: "Referenced, not quoted." },
  },
  {
    id: "tabari-jami",
    title: { ar: "جامع البيان عن تأويل آي القرآن", en: "Jāmiʿ al-Bayān" },
    author: { ar: "الطبري (ت ٣١٠هـ)", en: "Al-Ṭabarī (d. 310 AH)" },
    kind: "tafsir",
    language: "ar",
    license: "Classical work (public domain); edition-specific rights may apply",
    verification: "referenced",
    notes: { ar: "مُشار إليه دون اقتباس حرفي.", en: "Referenced, not quoted." },
  },
  {
    id: "ibn-ashur-tahrir",
    title: { ar: "التحرير والتنوير", en: "Al-Taḥrīr wa al-Tanwīr" },
    author: { ar: "محمد الطاهر ابن عاشور (ت ١٣٩٣هـ)", en: "Muḥammad al-Ṭāhir ibn ʿĀshūr (d. 1393 AH)" },
    kind: "tafsir",
    language: "ar",
    license: "Copyright status must be confirmed before ingestion",
    verification: "referenced",
    notes: { ar: "مُشار إليه دون اقتباس حرفي.", en: "Referenced, not quoted." },
  },
  {
    id: "ibn-anbari-insaf",
    title: { ar: "الإنصاف في مسائل الخلاف بين النحويين البصريين والكوفيين", en: "Al-Inṣāf fī Masāʾil al-Khilāf" },
    author: { ar: "أبو البركات ابن الأنباري (ت ٥٧٧هـ)", en: "Abū al-Barakāt ibn al-Anbārī (d. 577 AH)" },
    kind: "grammar",
    language: "ar",
    license: "Classical work (public domain); edition-specific rights may apply",
    verification: "referenced",
    notes: {
      ar: "المسألة الأولى: الخلاف في اشتقاق «الاسم».",
      en: "First issue: the disagreement over the derivation of ism.",
    },
  },
  {
    id: "bukhari-bad-al-wahy",
    title: { ar: "صحيح البخاري — كتاب بدء الوحي", en: "Ṣaḥīḥ al-Bukhārī — Book of the Beginning of Revelation" },
    author: { ar: "البخاري (ت ٢٥٦هـ)", en: "Al-Bukhārī (d. 256 AH)" },
    kind: "hadith",
    language: "ar",
    license: "Classical work (public domain)",
    verification: "referenced",
    notes: {
      ar: "حديث عائشة في بدء الوحي (رقم ٣ في الترقيم الشائع). يلزم التحقق من الترقيم حسب الطبعة.",
      en: "ʿĀʾisha's report on the beginning of revelation (no. 3 in common numbering). Numbering must be checked per edition.",
    },
  },
];

export const getSource = (id: string) => SOURCES.find((s) => s.id === id);
