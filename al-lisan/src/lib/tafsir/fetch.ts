import "server-only";
import { TAFSIR_RELEASE, TAFSIRS, type TafsirSource } from "./sources";

export type TafsirText = {
  source: TafsirSource;
  /** Verbatim text, or null when this work has no comment on this verse. */
  text: string | null;
  /** The verse the text is filed under, when the comment on this verse is filed with an earlier one. */
  filedUnder: number | null;
  url: string;
};

const base = (slug: string) => `https://raw.githubusercontent.com/spa5k/tafsir_api/${TAFSIR_RELEASE}/tafsir/${slug}`;

/** One verse's comment from one work. The pinned release never changes, so responses are cached for a month. */
export async function fetchAyah(slug: string, surah: number, ayah: number): Promise<string | null> {
  try {
    const res = await fetch(`${base(slug)}/${surah}/${ayah}.json`, { next: { revalidate: 60 * 60 * 24 * 30 } });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: unknown };
    const text = typeof data.text === "string" ? data.text.replace(/<[^>]+>/g, "").trim() : "";
    return text || null;
  } catch {
    return null;
  }
}

/**
 * Works often comment on a group of verses at once and file the comment under the group's first
 * verse. When a verse has no text of its own, look back a few verses for that group comment.
 */
export async function getTafsir(source: TafsirSource, surah: number, ayah: number): Promise<TafsirText> {
  const url = `${base(source.slug)}/${surah}/${ayah}.json`;
  const own = await fetchAyah(source.slug, surah, ayah);
  if (own) return { source, text: own, filedUnder: null, url };
  for (let a = ayah - 1; a >= Math.max(1, ayah - 6); a--) {
    const t = await fetchAyah(source.slug, surah, a);
    if (t) return { source, text: t, filedUnder: a, url: `${base(source.slug)}/${surah}/${a}.json` };
  }
  return { source, text: null, filedUnder: null, url };
}

export const getAllTafsirs = (surah: number, ayah: number) => Promise.all(TAFSIRS.map((s) => getTafsir(s, surah, ayah)));

/**
 * For a page: the first work that has a comment on the verse, loaded, and the others marked to
 * be loaded when the reader opens them (text undefined = not loaded yet).
 */
export async function getTafsirsLight(surah: number, ayah: number): Promise<{ source: TafsirSource; text: string | null | undefined; filedUnder: number | null }[]> {
  const out: { source: TafsirSource; text: string | null | undefined; filedUnder: number | null }[] = TAFSIRS.map((source) => ({ source, text: undefined, filedUnder: null }));
  for (const entry of out) {
    const r = await getTafsir(entry.source, surah, ayah);
    entry.text = r.text;
    entry.filedUnder = r.filedUnder;
    if (r.text) break;
  }
  return out;
}
