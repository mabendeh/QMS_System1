import "server-only";
import { getServiceSupabase } from "@/lib/supabase/server";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** AI messages used in the trailing 24 hours (one user, or everyone when userId is null). */
export async function aiMessagesLast24h(userId: string | null): Promise<number> {
  const db = getServiceSupabase();
  if (!db) return 0;
  let q = db
    .from("usage_records")
    .select("id", { count: "exact", head: true })
    .eq("feature", "ai_message")
    .gte("occurred_at", new Date(Date.now() - DAY_MS).toISOString());
  if (userId) q = q.eq("user_id", userId);
  const { count } = await q;
  return count ?? 0;
}
