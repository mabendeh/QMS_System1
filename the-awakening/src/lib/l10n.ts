/** Every piece of player-facing text is a pair. The type makes a missing translation a compile error. */
export type L = { en: string; ar: string };
export type Locale = keyof L;
export const locales: readonly Locale[] = ["ar", "en"];
export const isLocale = (v: unknown): v is Locale => v === "ar" || v === "en";
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

export const isL = (v: unknown): v is L =>
  typeof v === "object" && v !== null && typeof (v as L).en === "string" && typeof (v as L).ar === "string";

/** Replaces {name} placeholders. Numbers are written in the reader's numerals. */
export function fill(text: string, vars: Record<string, string | number>, locale: Locale): string {
  return text.replace(/\{(\w+)\}/g, (whole, k: string) => {
    const v = vars[k];
    if (v === undefined) return whole;
    return typeof v === "number" ? num(v, locale) : v;
  });
}

export const num = (n: number, locale: Locale) =>
  new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 1 }).format(n);

/** All text pairs in a content tree, keyed by path ("w1.registry.title"). This is what the admin edits. */
export function flatten(tree: unknown, prefix: string): Record<string, L> {
  const out: Record<string, L> = {};
  const walk = (node: unknown, path: string) => {
    if (isL(node)) out[path] = node;
    else if (typeof node === "object" && node !== null)
      for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
  };
  walk(tree, prefix);
  return out;
}

export type Overrides = Record<string, Partial<L>>;

/** Published edits from the database laid over the text in code. Empty edits never blank out a line. */
export function applyOverrides<T>(tree: T, prefix: string, overrides: Overrides): T {
  if (Object.keys(overrides).length === 0) return tree;
  const walk = (node: unknown, path: string): unknown => {
    if (isL(node)) {
      const o = overrides[path];
      return o ? { en: o.en?.trim() || node.en, ar: o.ar?.trim() || node.ar } : node;
    }
    if (Array.isArray(node)) return node.map((v, i) => walk(v, `${path}.${i}`));
    if (typeof node === "object" && node !== null)
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, `${path}.${k}`)]));
    return node;
  };
  return walk(tree, prefix) as T;
}
