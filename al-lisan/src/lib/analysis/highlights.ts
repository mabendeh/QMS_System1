import type { Facts } from "./report";

/**
 * What the computed evidence already says about a range before any commentary is written.
 * Pure and deterministic: it only selects and ranks facts the platform has counted, so it can
 * be shown at once, with or without the AI layer.
 */
export type Highlights = {
  /** The rarest roots of the range (fewest occurrences in the whole Quran), rarest first. */
  rare: { root: string; inQuran: number; onlyHere: boolean }[];
  /** Near-synonym pairs the range raises, with how often the two terms meet. */
  pairs: { id: string; a: string; b: string; together: number }[];
  /** The verse elsewhere that shares the most roots with the range. */
  strongest: { key: string; surah: number; ayah: number; shared: string[] } | null;
  /** How many other verses the tartil candidates span. */
  linked: number;
  concepts: number;
  /** Set for a legislative example of the theory of limits. */
  limit: string | null;
  refrains: number;
};

export function highlights(facts: Facts): Highlights {
  const rare = [...facts.roots]
    .sort((x, y) => x.inQuran - y.inQuran || x.root.localeCompare(y.root))
    .slice(0, 3)
    .map((r) => ({ root: r.root, inQuran: r.inQuran, onlyHere: r.inQuran === r.inScope }));
  const best = [...facts.crossRefs].sort((x, y) => y.sharedRoots.length - x.sharedRoots.length)[0];
  return {
    rare,
    pairs: facts.pairs.map((p) => ({ id: p.id, a: p.a.label, b: p.b.label, together: p.together })),
    strongest: best ? { key: best.key, surah: best.surah, ayah: best.ayah, shared: best.sharedRoots } : null,
    linked: facts.crossRefs.length,
    concepts: facts.concepts.length,
    limit: facts.limitExample?.type ?? null,
    refrains: facts.refrains.length,
  };
}
