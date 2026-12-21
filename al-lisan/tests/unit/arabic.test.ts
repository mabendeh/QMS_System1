import { describe, expect, it } from "vitest";
import { hasArabic, normalizeArabic, stripDiacritics, toArabicDigits } from "@/lib/quran/arabic";

describe("Arabic text utilities", () => {
  it("strips diacritics and Quranic annotation marks", () => {
    expect(stripDiacritics("ٱقْرَأْ")).toBe("ٱقرأ");
  });
  it("normalizes alif forms, hamza seats and ta marbuta (matches SQL normalize_arabic)", () => {
    expect(normalizeArabic("ٱقْرَأْ")).toBe("اقرا");
    expect(normalizeArabic("إِنَّ")).toBe("ان");
    expect(normalizeArabic("آمَنُوا")).toBe("امنوا");
    expect(normalizeArabic("رَحْمَة")).toBe("رحمه");
    expect(normalizeArabic("هُدًى")).toBe("هدي");
    expect(normalizeArabic("سَمَاء")).toBe("سما");
  });
  it("detects Arabic script", () => {
    expect(hasArabic("قرأ")).toBe(true);
    expect(hasArabic("read")).toBe(false);
  });
  it("formats Arabic-Indic digits", () => {
    expect(toArabicDigits(96)).toBe("٩٦");
  });
});
