/** Locale-aware number formatting: Arabic-Indic digits in Arabic, Western in English. */
export function formatNumber(locale: string, n: number): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : "en-US").format(n);
}

export function formatMoney(locale: string, usd: number): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : "en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: usd % 1 === 0 ? 0 : 2,
  }).format(usd);
}

export const verseHref = (surah: number, ayah: number, word?: number) =>
  `/quran/${surah}/${ayah}${word ? `?w=${word}` : ""}`;

/** Particle page for a segment: /particles/<POS>/<lemma> (written form when the corpus gives no lemma). */
export const particleHref = (pos: string, lemma: string) =>
  `/particles/${encodeURIComponent(pos)}/${encodeURIComponent(lemma)}`;

/** Pattern detail page: /patterns/<refrain|phrase|pair>/<id>. */
export const patternHref = (kind: "refrain" | "phrase" | "pair", id: string) =>
  `/patterns/${kind}/${encodeURIComponent(id)}`;

export const rootHref = (root: string) => `/root/${encodeURIComponent(root)}`;

export function formatPercent(locale: string, share: number): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : "en-US", { style: "percent", maximumFractionDigits: 0 }).format(share);
}

/**
 * Arguments for plural messages: `count` selects the plural form, `n` is the number as displayed
 * (Arabic-Indic digits in Arabic). Messages use {n} instead of ICU "#", which would print Western digits.
 */
export const countArgs = (locale: string, count: number) => ({ count, n: formatNumber(locale, count) });
