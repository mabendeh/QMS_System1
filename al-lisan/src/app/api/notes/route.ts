import { z } from "zod";
import { fail, json, parseBody, requireUser } from "@/lib/api";
import { getUserPlan } from "@/lib/billing/entitlements";
import { getVerse } from "@/lib/quran/data";

const Body = z.object({
  surah: z.number().int().min(1).max(114),
  ayah: z.number().int().min(1).max(286),
  word: z.number().int().min(1).max(200).optional(),
  kind: z.enum(["note", "reflection", "highlight"]).default("note"),
  body: z.string().trim().min(1).max(20000),
});

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { data, error } = await auth.supabase
    .from("notes")
    .select("id,surah,ayah,word_position,kind,body,created_at,updated_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return fail(500, "query_failed");
  return json({ notes: data });
}

export async function POST(req: Request) {
  const auth = await requireUser(req, 30);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { surah, ayah, word, kind, body: text } = body.data;
  if (!(await getVerse(surah, ayah))) return fail(400, "unknown_verse");

  // Plan limit enforced on the server.
  const plan = await getUserPlan(auth.user.id);
  const limit = plan.entitlements.notesLimit;
  if (limit !== null) {
    const { count } = await auth.supabase.from("notes").select("id", { count: "exact", head: true });
    if ((count ?? 0) >= limit) return fail(402, "notes_limit_reached", { limit });
  }

  const { data, error } = await auth.supabase
    .from("notes")
    .insert({ user_id: auth.user.id, surah, ayah, word_position: word ?? null, kind, body: text })
    .select("id")
    .single();
  if (error) return fail(500, "insert_failed");
  return json({ id: data.id }, 201);
}

const DeleteBody = z.object({ id: z.string().uuid() });
export async function DELETE(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, DeleteBody);
  if ("error" in body) return body.error;
  const { error } = await auth.supabase.from("notes").delete().eq("id", body.data.id);
  if (error) return fail(500, "delete_failed");
  return json({ ok: true });
}
