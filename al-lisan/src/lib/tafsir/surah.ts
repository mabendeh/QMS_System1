import "server-only";
import { fetchAyah } from "./fetch";
import { getTafsirSource, type TafsirSource } from "./sources";

/** Works whose comment on a surah's first verse opens with an introduction to the surah. */
const INTRO_WORKS = ["ibn-kathir", "qurtubi", "razi", "tabari"];

export type Intro = { source: TafsirSource; excerpt: string; full: boolean };

/** The opening of each work's comment on the surah's first verse, verbatim, page markers removed, cut at a sentence end. */
export function excerpt(text: string, max = 700): { excerpt: string; full: boolean } {
  const clean = text.replace(/\(p-[^)]*\)/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length <= max) return { excerpt: clean, full: true };
  const cut = Math.max(clean.lastIndexOf(".", max), clean.lastIndexOf("،", max), clean.lastIndexOf("\n", max));
  return { excerpt: clean.slice(0, cut > max / 2 ? cut + 1 : max).trim() + " …", full: false };
}

const cache = new Map<number, Promise<Intro[]>>();
export function getSurahIntros(surah: number): Promise<Intro[]> {
  if (!cache.has(surah))
    cache.set(
      surah,
      Promise.all(
        INTRO_WORKS.map(async (id) => {
          const source = getTafsirSource(id)!;
          const t = await fetchAyah(source.slug, surah, 1);
          return t ? { source, ...excerpt(t) } : null;
        }),
      ).then((xs) => xs.filter((x): x is Intro => !!x)),
    );
  return cache.get(surah)!;
}
