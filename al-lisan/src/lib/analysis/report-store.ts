import "server-only";
import { getServiceSupabase, getSupabase } from "@/lib/supabase/server";
import { reportKey, type AnalysisParams, type Report, type StoredReport } from "./report";

/** The saved commentary for a request, or null. Public data (RLS lets everyone read it). */
export async function getStoredReport(params: AnalysisParams): Promise<StoredReport | null> {
  const db = getServiceSupabase() ?? (await getSupabase());
  if (!db) return null;
  const { data } = await db
    .from("analysis_reports")
    .select("report, model, verification, created_at")
    .eq("key", reportKey(params))
    .neq("verification", "rejected")
    .maybeSingle();
  if (!data?.report) return null;
  return { report: data.report as Report, model: data.model, verification: data.verification, createdAt: data.created_at };
}

/** Save a checked report (service role only). Returns false when it could not be saved. */
export async function saveReport(params: AnalysisParams, report: Report, model: string, userId: string | null) {
  const db = getServiceSupabase();
  if (!db) return false;
  const { error } = await db.from("analysis_reports").upsert(
    {
      key: reportKey(params),
      surah: params.surah,
      from_ayah: params.from,
      to_ayah: params.to,
      locale: params.locale,
      options: { window: params.window, depth: params.depth, lenses: params.lenses, strict: params.strict },
      report,
      model,
      generated_by: userId,
    },
    { onConflict: "key", ignoreDuplicates: true },
  );
  if (error) console.error("analysis report could not be saved", error.message);
  return !error;
}
