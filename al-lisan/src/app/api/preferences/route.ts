import { z } from "zod";
import { json, parseBody, requireUser } from "@/lib/api";

const Body = z.object({ locale: z.enum(["ar", "en"]) });

/** Persist the interface language to the signed-in user's profile (cross-device). */
export async function POST(req: Request) {
  const auth = await requireUser(req, 30);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { error } = await auth.supabase
    .from("profiles")
    .update({ preferred_locale: body.data.locale })
    .eq("id", auth.user.id);
  if (error) return json({ error: "update_failed" }, 500);
  return json({ ok: true });
}
