"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { sources as own } from "@/content/evidence";
import { ui } from "@/content/ui";
import { world1 } from "@/content/world1";
import { embedUrl, mediaSchema } from "@/engine/media";
import { flatten } from "@/lib/l10n";
import { CONTENT_TAG } from "@/lib/live-data";
import { getMe, getSupabase, type Role } from "@/lib/supabase/server";

/** Every action checks the role here and again in the database, whose rules are the ones that count. */
export type Outcome = { ok: true } | { ok: false; why: "notAllowed" | "taken" | "linked" | "lastAdmin" | "placeholders" | "needCaptions" | "invalid" | "other"; fields?: string[] };

type Db = NonNullable<Awaited<ReturnType<typeof getSupabase>>>;
type DbResult = { error: { code?: string; message: string } | null };
const outcome = ({ error }: DbResult): Outcome => {
  if (!error) return { ok: true };
  if (error.code === "42501") return { ok: false, why: "notAllowed" };
  if (error.code === "23505") return { ok: false, why: "taken" };
  if (error.code === "23503") return { ok: false, why: "linked" };
  console.error("[admin]", error.code, error.message);
  return { ok: false, why: "other" };
};
async function run<S extends z.ZodType>(roles: Role[], schema: S, form: FormData, work: (db: Db, v: z.infer<S>) => Promise<Outcome>): Promise<Outcome> {
  const me = await getMe();
  const db = await getSupabase();
  if (!me || !db || !(me.role === "admin" || roles.includes(me.role))) return { ok: false, why: "notAllowed" };
  const v = schema.safeParse({ ...Object.fromEntries(form), sources: form.getAll("sources") });
  if (!v.success) return { ok: false, why: "invalid", fields: [...new Set(v.error.issues.map((i) => String(i.path[0])))] };
  const r = await work(db, v.data);
  if (r.ok) updateTag(CONTENT_TAG);
  return r;
}

const line = z.string().trim().min(2).max(2000);
const id = z.string().regex(/^[a-z0-9-]{2,60}$/);
const on = z.preprocess((v) => v === "on", z.boolean());
const optional = z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(500).nullable());

const worldSchema = z.object({
  n: z.coerce.number().int().min(1).max(99), title_en: line, title_ar: line, question_en: line, question_ar: line,
  experience_en: line, experience_ar: line, published: on,
});
export async function saveWorld(form: FormData) {
  return run(["editor"], worldSchema, form, async (db, v) => outcome(await db.from("worlds").upsert({ ...v, updated_at: new Date().toISOString() })));
}

const marks = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
const textSchema = z.object({ key: z.string().max(160), en: z.string().trim().max(4000), ar: z.string().trim().max(4000), intent: z.enum(["draft", "publish", "revert"]) });
export async function saveText(form: FormData) {
  return run(["editor"], textSchema, form, async (db, v) => {
    const base = { ...flatten(ui, "ui"), ...flatten(world1, "w1") }[v.key];
    if (!base) return { ok: false, why: "invalid", fields: ["key"] };
    if (v.intent === "revert") return outcome(await db.from("texts").delete().eq("key", v.key));
    if (!v.en || !v.ar) return { ok: false, why: "invalid", fields: [v.en ? "ar" : "en"] };
    if (marks(v.en) !== marks(base.en) || marks(v.ar) !== marks(base.ar)) return { ok: false, why: "placeholders" };
    const row = { key: v.key, en: v.en, ar: v.ar, updated_at: new Date().toISOString() };
    const saved = outcome(await db.from("texts").upsert({ ...row, status: v.intent === "draft" ? "draft" : "published" }));
    return saved.ok && v.intent === "publish" ? outcome(await db.from("texts").delete().eq("key", v.key).eq("status", "draft")) : saved;
  });
}

const sourceSchema = z.object({
  id, title: line, authors: line, year: z.string().trim().min(2).max(40), venue: line, url: z.url({ protocol: /^https$/ }),
  doi: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^10\.\d{4,9}\/\S+$/).nullable()),
  kind: z.enum(["empirical", "meta-analysis", "review", "reference", "primary-text"]),
  checked_level: z.enum(["record", "abstract", "secondary"]), honest: z.literal("on"),
});
export async function addSource(form: FormData) {
  return run(["editor", "reviewer"], sourceSchema, form, async (db, v) => outcome(await db.from("sources").insert({ ...v, honest: undefined })));
}

const claimSchema = z.object({
  id, world: z.coerce.number().int().min(1).max(99), stage: z.string().regex(/^[a-z]{2,40}$/), category: z.enum(["A", "B", "C", "D"]),
  statement_en: line, statement_ar: line, summary_en: line, summary_ar: line, link_en: line, link_ar: line,
  limits_en: z.string().trim().min(20).max(2000), limits_ar: z.string().trim().min(20).max(2000), sources: z.array(id).min(1).max(12),
});
export async function addClaim(form: FormData) {
  return run(["editor", "reviewer"], claimSchema, form, async (db, { sources, ...v }) => {
    const used = own.filter((s) => sources.includes(s.id));
    // Established and strong evidence must rest on research, not on an argument or a text.
    if (v.category === "A" || v.category === "B") {
      const { data } = await db.from("sources").select("kind").in("id", sources);
      const kinds = [...used.map((s) => s.kind as string), ...(data ?? []).map((s) => s.kind as string)];
      if (!kinds.some((k) => ["empirical", "meta-analysis", "review"].includes(k))) return { ok: false, why: "invalid", fields: ["category", "sources"] };
    }
    // A source shipped in code is copied into the database the first time a claim there cites it.
    if (used.length) {
      const copied = outcome(await db.from("sources").upsert(used.map(({ checked, doi, ...x }) => ({ ...x, doi: doi ?? null, checked_on: checked.on, checked_level: checked.level })), { onConflict: "id", ignoreDuplicates: true }));
      if (!copied.ok) return copied;
    }
    const made = outcome(await db.from("claims").insert(v));
    if (!made.ok) return made;
    const tied = outcome(await db.from("claim_sources").insert(sources.map((source_id) => ({ claim_id: v.id, source_id }))));
    if (!tied.ok) await db.from("claims").delete().eq("id", v.id); // never leave a claim without its sources
    return tied;
  });
}
export async function review(form: FormData) {
  const schema = z.object({ claim_id: id, decision: z.enum(["approve", "changes", "retire"]), note: z.string().trim().min(10).max(4000) });
  return run(["reviewer"], schema, form, async (db, v) => outcome(await db.from("reviews").insert(v)));
}

export async function saveMedia(form: FormData) {
  const schema = mediaSchema.omit({ status: true }).extend({ captions_en: optional, captions_ar: optional, ready: on });
  return run(["editor"], schema, form, async (db, { ready, ...v }) => {
    if (!embedUrl(v)) return { ok: false, why: "invalid", fields: ["ref"] };
    if (ready && v.provider === "file" && !(v.captions_en && v.captions_ar)) return { ok: false, why: "needCaptions" };
    return outcome(await db.from("media").upsert({ ...v, status: ready ? "ready" : "draft" }));
  });
}
export async function removeMedia(form: FormData) {
  return run(["editor"], z.object({ id }), form, async (db, v) => outcome(await db.from("media").delete().eq("id", v.id)));
}

export async function setRole(form: FormData) {
  return run([], z.object({ id: z.uuid(), role: z.enum(["player", "editor", "reviewer", "admin"]) }), form, async (db, v) => {
    const r = await db.rpc("set_role", { target: v.id, new_role: v.role });
    return r.error?.code === "23514" ? { ok: false, why: "lastAdmin" } : outcome(r);
  });
}
export async function setAccess(form: FormData) {
  return run([], z.object({ id: z.uuid(), intent: z.enum(["grant", "revoke"]) }), form, async (db, v) => {
    const ended = outcome(await db.from("memberships").delete().eq("user_id", v.id).eq("plan_id", "traveller"));
    if (!ended.ok || v.intent === "revoke") return ended;
    return outcome(await db.from("memberships").insert({ user_id: v.id, plan_id: "traveller", status: "active", period_end: new Date(Date.now() + 365 * 864e5).toISOString() }));
  });
}
