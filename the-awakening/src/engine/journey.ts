import { z } from "zod";
import type { StageId } from "@/content/evidence";

/**
 * The player's journey. Two parts, kept apart on purpose:
 *   progress  what was visited and measured. May sync to an account.
 *   entries   words and beliefs the player wrote. Leave the device ONLY if `progress.backup.on` is true.
 * Everything is versioned by time so two devices can be merged without losing writing.
 */
export const stages = ["registry", "banners", "crossing", "square", "archive", "gate", "vow"] as const satisfies readonly StageId[];
const bit = z.union([z.literal(0), z.literal(1)]);

export const progressSchema = z.object({
  introSeen: z.boolean().default(false),
  guessBefore: z.number().min(0).max(100).optional(),
  guessAfter: z.number().min(0).max(100).optional(),
  arrival: z.object({ defaults: z.array(bit).length(4), chosen: z.array(bit).length(4) }).optional(),
  done: z.array(z.enum(stages)).default([]),
  fragments: z.array(z.string().max(40)).max(50).default([]),
  /** Limitations the player opened, by claim id. */
  limitsRead: z.array(z.string().max(60)).max(200).default([]),
  results: z.record(z.string().max(40), z.record(z.string().max(40), z.union([z.number(), z.string().max(60), z.boolean()]))).default({}),
  finishedAt: z.string().optional(),
  /** Consent to back up writing. Carries its own time, so the latest decision wins on every device. */
  backup: z.object({ on: z.boolean(), at: z.string() }).default({ on: false, at: "" }),
  updatedAt: z.string().default(""),
});
export type Progress = z.infer<typeof progressSchema>;

export const entrySchema = z.object({
  id: z.string().min(1).max(80),
  kind: z.enum(["reflection", "beliefs", "experiment"]),
  body: z.unknown(),
  updatedAt: z.string(),
  deleted: z.boolean().optional(),
});
export type Entry = z.infer<typeof entrySchema>;

export type ExperimentBody = {
  cue: string;
  act: string;
  predict: string;
  startedOn: string;
  days: Record<string, { noticed: boolean; note: string }>;
};

export const journeySchema = z.object({
  v: z.literal(1),
  progress: progressSchema,
  entries: z.record(z.string(), entrySchema),
});
export type Journey = z.infer<typeof journeySchema>;

export const emptyJourney = (): Journey => ({ v: 1, progress: progressSchema.parse({}), entries: {} });

/** Anything unreadable becomes a fresh journey rather than a crash. */
export function parseJourney(raw: string | null): Journey {
  if (!raw) return emptyJourney();
  try {
    return journeySchema.parse(JSON.parse(raw));
  } catch {
    return emptyJourney();
  }
}

const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

/** Progress only ever accumulates; for single values the more recently changed side wins. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const [old, recent] = a.updatedAt <= b.updatedAt ? [a, b] : [b, a];
  return {
    ...old,
    ...Object.fromEntries(Object.entries(recent).filter(([, v]) => v !== undefined)),
    introSeen: a.introSeen || b.introSeen,
    done: stages.filter((s) => a.done.includes(s) || b.done.includes(s)),
    fragments: union(a.fragments, b.fragments),
    limitsRead: union(a.limitsRead, b.limitsRead),
    results: { ...old.results, ...recent.results },
    finishedAt: [a.finishedAt, b.finishedAt].filter(Boolean).sort()[0],
    backup: a.backup.at >= b.backup.at ? a.backup : b.backup,
    updatedAt: recent.updatedAt,
  };
}

export function mergeEntries(a: Record<string, Entry>, b: Record<string, Entry>): Record<string, Entry> {
  const out = { ...a };
  for (const [id, e] of Object.entries(b)) if (!out[id] || out[id].updatedAt < e.updatedAt) out[id] = e;
  return out;
}

export function isOpen(stage: StageId, p: Progress): boolean {
  const has = (s: StageId) => p.done.includes(s);
  if (stage === "archive") return (["registry", "banners", "crossing", "square"] as const).every(has);
  if (stage === "gate") return has("archive");
  if (stage === "vow") return has("gate");
  return p.arrival !== undefined;
}

/** How far dawn has risen, 0 to 1. The whole city is drawn from this one number. */
export const dawn = (p: Progress) => (p.finishedAt ? 1 : Math.min(0.92, p.done.length * 0.125 + p.fragments.length * 0.015));

/** Achievements reward looking closely and changing one's mind; never agreement, speed or disclosure. */
export const discoveryIds = ["first-light", "found-one", "found-all", "read-limits", "sceptic", "stood-by", "self-experiment", "returned"] as const;
export type DiscoveryId = (typeof discoveryIds)[number];
export function discoveries(j: Journey): DiscoveryId[] {
  const p = j.progress;
  const live = Object.values(j.entries).filter((e) => !e.deleted);
  const exp = live.filter((e) => e.kind === "experiment").map((e) => e.body as ExperimentBody);
  const test: Record<DiscoveryId, boolean> = {
    "first-light": p.done.length > 0,
    "found-one": p.fragments.length > 0,
    "found-all": p.fragments.length >= 3,
    "read-limits": p.limitsRead.length > 0,
    sceptic: p.limitsRead.length >= 5,
    "stood-by": p.done.includes("archive"),
    "self-experiment": exp.length > 0,
    returned: exp.some((e) => Object.keys(e.days ?? {}).length >= 3),
  };
  return discoveryIds.filter((d) => test[d]);
}
