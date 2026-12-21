/**
 * Kinds of discourse (نوع الطرح): analytical categories for studying the Quran's discourse.
 * They are not a division the Quran itself states. Shared by server and client code.
 */
export const VERSE_TYPES = ["story", "law", "theology", "argument", "guidance", "ethics", "creation", "hereafter", "parable", "self", "general"] as const;
export type VerseType = (typeof VERSE_TYPES)[number];

export const TYPE_LABEL: Record<VerseType, { ar: string; en: string }> = {
  story: { ar: "القصص القرآني", en: "Quranic narratives" },
  law: { ar: "التشريع", en: "Legislation" },
  theology: { ar: "العقيدة والتوحيد", en: "Theology and monotheism" },
  argument: { ar: "الجدل والحجاج", en: "Argumentation" },
  guidance: { ar: "الدعوة والهداية", en: "Invitation and guidance" },
  ethics: { ar: "الأخلاق والقيم", en: "Ethics and values" },
  creation: { ar: "الكون والخلق", en: "Creation and the natural world" },
  hereafter: { ar: "المشاهد الأخروية", en: "Eschatological scenes" },
  parable: { ar: "الأمثال والصور البيانية", en: "Parables and imagery" },
  self: { ar: "التزكية والنفس الإنسانية", en: "The human self" },
  general: { ar: "خطاب عام", en: "General address" },
};

/** One hue per kind, readable on the ivory page. */
export const TYPE_COLOR: Record<VerseType, string> = {
  story: "#b07a1e",
  law: "#17593f",
  theology: "#2b4c7e",
  argument: "#c0612b",
  guidance: "#2f8f86",
  ethics: "#7a8a2a",
  creation: "#2f7fb0",
  hereafter: "#6b4fa0",
  parable: "#b0475b",
  self: "#8a5a44",
  general: "#a3a89f",
};

export type Confidence = "high" | "medium" | "low";
export const CONFIDENCE_LABEL: Record<Confidence, { ar: string; en: string }> = {
  high: { ar: "ثقة عالية", en: "High confidence" },
  medium: { ar: "ثقة متوسطة", en: "Medium confidence" },
  low: { ar: "ثقة منخفضة", en: "Low confidence" },
};
