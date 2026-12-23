import { claims as baseClaims, sources as baseSources, type Claim, type Source } from "@/content/evidence";
import { worlds as baseWorlds, type World } from "@/content/worlds";
import type { Membership } from "@/engine/access";
import type { Media } from "@/engine/media";
import type { L, Overrides } from "@/lib/l10n";

/** What the database adds to the built-in content. Every field may be empty; the game is whole without it. */
export type LiveData = {
  overrides: Overrides;
  worlds: { n: number; title: L; question: L; experience: L; published: boolean }[];
  claims: Claim[];
  sources: Source[];
  retired: string[];
  media: Media[];
  memberships: Membership[];
  user: { id: string; staff: boolean } | null;
  accounts: boolean;
};
export const noLive: LiveData = { overrides: {}, worlds: [], claims: [], sources: [], retired: [], media: [], memberships: [], user: null, accounts: false };

export type Live = Omit<LiveData, "worlds" | "retired"> & { worlds: World[] };

const pick = (l: L, base: L): L => ({ en: l.en.trim() || base.en, ar: l.ar.trim() || base.ar });

/**
 * A database row can rename a world or take it offline. It can never open a world that has not been
 * built: `open` comes from code only, so publishing cannot produce an empty world.
 */
export function mergeWorlds(rows: LiveData["worlds"]): World[] {
  const known = baseWorlds.map((w) => {
    const r = rows.find((x) => x.n === w.n);
    if (!r) return w;
    return { ...w, title: pick(r.title, w.title), question: pick(r.question, w.question), experience: pick(r.experience, w.experience), status: w.status === "open" && !r.published ? ("building" as const) : w.status };
  });
  const added = rows.filter((r) => r.published && !baseWorlds.some((w) => w.n === r.n)).map((r): World => ({ n: r.n, slug: `world-${r.n}`, title: r.title, question: r.question, experience: r.experience, status: "building", free: false }));
  return [...known, ...added].sort((a, b) => a.n - b.n);
}

export function mergeLive(d: LiveData): Live {
  const own = new Set(baseClaims.map((c) => c.id));
  const ownSources = new Set(baseSources.map((s) => s.id));
  return {
    ...d,
    worlds: mergeWorlds(d.worlds),
    claims: [...baseClaims.filter((c) => !d.retired.includes(c.id)), ...d.claims.filter((c) => !own.has(c.id))],
    sources: [...baseSources, ...d.sources.filter((s) => !ownSources.has(s.id))],
  };
}
