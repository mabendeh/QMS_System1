import "server-only";
import { getServiceSupabase, getSupabase } from "@/lib/supabase/server";
import { VerseAnalysisSchema, type StoredVerseAnalysis, type VerseAnalysis } from "./verse-analysis";

/** The saved analysis of a verse in one language, or null. Public data (RLS allows everyone to read). */
export async function getStoredVerseAnalysis(surah: number, ayah: number, locale: "ar" | "en"): Promise<StoredVerseAnalysis | null> {
  const db = getServiceSupabase() ?? (await getSupabase());
  if (!db) return null;
  const { data } = await db
    .from("verse_analyses")
    .select("sections, model, verification, created_at")
    .eq("surah", surah)
    .eq("ayah", ayah)
    .eq("locale", locale)
    .neq("verification", "rejected")
    .maybeSingle();
  if (!data) return null;
  const sections = VerseAnalysisSchema.safeParse(data.sections);
  if (!sections.success) return null;
  return { sections: sections.data, model: data.model, verification: data.verification, createdAt: data.created_at };
}

/** Save a generated analysis (service role only). Returns false when it could not be saved. */
export async function saveVerseAnalysis(row: {
  surah: number;
  ayah: number;
  locale: "ar" | "en";
  sections: VerseAnalysis;
  model: string;
  userId: string | null;
}) {
  const db = getServiceSupabase();
  if (!db) return false;
  const { error } = await db.from("verse_analyses").upsert(
    { surah: row.surah, ayah: row.ayah, locale: row.locale, sections: row.sections, model: row.model, generated_by: row.userId, verification: "draft" },
    { onConflict: "surah,ayah,locale", ignoreDuplicates: true },
  );
  if (error) console.error("verse analysis could not be saved", error.message);
  return !error;
}
