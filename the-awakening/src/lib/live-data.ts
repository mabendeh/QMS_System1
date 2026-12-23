import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Category, Claim, Source, StageId } from "@/content/evidence";
import type { Membership } from "@/engine/access";
import { mediaSchema } from "@/engine/media";
import { noLive, type LiveData } from "@/game/live";
import { accountsOn, SCHEMA, supabaseKey, supabaseUrl } from "./supabase/env";
import { getMe, getSupabase } from "./supabase/server";

export const CONTENT_TAG = "awakening-content";
/** Published content, read as an anonymous visitor so that a draft can never leak, cached for a minute. */
function publicClient() {
  return createClient(supabaseUrl, supabaseKey, {
    db: { schema: SCHEMA },
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, next: { revalidate: 60, tags: [CONTENT_TAG] } }) },
  });
}
const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error || r.data === null) throw new Error(r.error?.message ?? "no data");
  return r.data;
};

async function content(): Promise<Pick<LiveData, "overrides" | "worlds" | "claims" | "sources" | "retired" | "media">> {
  const db = publicClient();
  const [texts, worlds, claims, sources, decisions, media] = await Promise.all([
    db.from("texts").select("key,en,ar"),
    db.from("worlds").select("*"),
    db.from("claims").select("*, claim_sources(source_id)"),
    db.from("sources").select("*"),
    db.rpc("claim_decisions"),
    db.from("media").select("*"),
  ]);
  return {
    overrides: Object.fromEntries(ok(texts).map((x) => [x.key, { en: x.en, ar: x.ar }])),
    worlds: ok(worlds).map((w) => ({ n: w.n, title: { en: w.title_en, ar: w.title_ar }, question: { en: w.question_en, ar: w.question_ar }, experience: { en: w.experience_en, ar: w.experience_ar }, published: w.published })),
    claims: ok(claims).map((c): Claim => ({
      id: c.id, world: c.world, stage: c.stage as StageId, category: c.category as Category,
      statement: { en: c.statement_en, ar: c.statement_ar }, summary: { en: c.summary_en, ar: c.summary_ar },
      limits: { en: c.limits_en, ar: c.limits_ar }, link: { en: c.link_en, ar: c.link_ar },
      sources: (c.claim_sources as { source_id: string }[]).map((s) => s.source_id),
    })),
    sources: ok(sources).map((s): Source => ({ id: s.id, title: s.title, authors: s.authors, year: s.year, venue: s.venue, url: s.url, doi: s.doi ?? undefined, kind: s.kind, checked: { on: s.checked_on, level: s.checked_level } })),
    retired: (ok(decisions) as { claim_id: string; decision: string }[]).filter((d) => d.decision === "retire").map((d) => d.claim_id),
    media: ok(media).flatMap((m) => mediaSchema.safeParse(m).data ?? []),
  };
}

/** If the database is missing or down, players get the built-in game instead of an error. */
export async function getLive(): Promise<LiveData> {
  if (!accountsOn()) return noLive;
  const [c, me] = await Promise.all([
    content().catch((e: Error) => {
      console.error("[content] falling back to built-in content:", e.message);
      return {};
    }),
    getMe().catch(() => null),
  ]);
  let memberships: Membership[] = [];
  if (me) {
    const db = await getSupabase();
    const { data } = (await db!.rpc("my_memberships")) as { data: { plan_id: Membership["plan"]; status: Membership["status"]; period_end: string | null }[] | null };
    memberships = (data ?? []).map((m) => ({ plan: m.plan_id, status: m.status, periodEnd: m.period_end }));
  }
  return { ...noLive, ...c, memberships, user: me ? { id: me.id, staff: me.role !== "player" } : null, accounts: true };
}
