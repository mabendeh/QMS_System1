import { z } from "zod";
import { fail, json, parseBody, requireUser } from "@/lib/api";
import { getVerse } from "@/lib/quran/data";

const Body = z.object({
  surah: z.number().int().min(1).max(114),
  ayah: z.number().int().min(1).max(286),
  word: z.number().int().min(1).max(200).optional(),
});

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { data, error } = await auth.supabase
    .from("bookmarks")
    .select("id,surah,ayah,word_position,created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return fail(500, "query_failed");
  return json({ bookmarks: data });
}

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { surah, ayah, word } = body.data;
  if (!(await getVerse(surah, ayah))) return fail(400, "unknown_verse");
  const { error } = await auth.supabase.from("bookmarks").upsert(
    { user_id: auth.user.id, surah, ayah, word_position: word ?? null },
    { onConflict: "user_id,surah,ayah,word_position", ignoreDuplicates: true },
  );
  if (error) return fail(500, "insert_failed");
  return json({ ok: true }, 201);
}

export async function DELETE(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { surah, ayah, word } = body.data;
  let q = auth.supabase.from("bookmarks").delete().eq("surah", surah).eq("ayah", ayah);
  q = word ? q.eq("word_position", word) : q.is("word_position", null);
  const { error } = await q;
  if (error) return fail(500, "delete_failed");
  return json({ ok: true });
}
