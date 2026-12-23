import type { World } from "@/content/worlds";

/**
 * Who may enter which world. Decided from database rows, never from the browser's word.
 * The evidence library, the journal, export, deletion and safety information are not listed here
 * because they are never behind a plan.
 */
export type PlanId = "explorer" | "traveller" | "family" | "institution" | "research";
export type Membership = { plan: PlanId; status: "active" | "past_due" | "canceled"; periodEnd: string | null };
const fullJourney: PlanId[] = ["traveller", "family", "institution"];
const GRACE_DAYS = 7;

export function isCurrent(m: Membership, now: Date): boolean {
  if (!m.periodEnd) return m.status === "active";
  const end = new Date(m.periodEnd).getTime();
  return now.getTime() < end + (m.status === "past_due" ? GRACE_DAYS * 864e5 : 0);
}
export function canEnter(world: Pick<World, "free" | "status">, memberships: Membership[], now = new Date()) {
  if (world.status !== "open") return "building" as const;
  if (world.free || memberships.some((m) => fullJourney.includes(m.plan) && isCurrent(m, now))) return "yes" as const;
  return "plan" as const;
}
