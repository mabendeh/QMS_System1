import "server-only";
import { getServiceSupabase, getSupabase } from "@/lib/supabase/server";
import { reportKey, type AnalysisParams, type Report, type StoredReport } from "./report";
import type { Passage } from "./report-input";

async function reader() {
  return getServiceSupabase() ?? (await getSupabase());
}

/** The saved commentary for a request, or null. Public data (RLS lets everyone read it). */
export async function getStoredReport(params: AnalysisParams): Promise<StoredReport | null> {
  const db = await reader();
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

type PassageRow = {
  id: string;
  work_id: string;
  edition: string | null;
  chapter: string | null;
  page: string;
  quotation: string | null;
  summary: string;
  verses: string[];
  concept_id: string | null;
};

/** Verified passages of Shahrour's books (checked by a person against a printed copy). Empty when none are indexed. */
export async function getVerifiedPassages(): Promise<Passage[]> {
  const db = await reader();
  if (!db) return [];
  const { data, error } = await db
    .from("library_passages")
    .select("id, work_id, edition, chapter, page, quotation, summary, verses, concept_id")
    .eq("verification", "verified")
    .limit(2000);
  if (error || !data) return [];
  return (data as PassageRow[]).map((r) => ({
    id: r.id,
    work: r.work_id,
    edition: r.edition,
    chapter: r.chapter,
    page: r.page,
    quotation: r.quotation,
    summary: r.summary,
    verses: r.verses ?? [],
    concept: r.concept_id,
  }));
}

/** Verified passages that name this verse ("2:255"). */
export async function getVersePassages(key: string): Promise<Passage[]> {
  return (await getVerifiedPassages()).filter((p) => p.verses.includes(key));
}
