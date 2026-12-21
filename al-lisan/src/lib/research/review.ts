import "server-only";
import { getSurahStudy } from "@/lib/quran/verse-types";
import { getSupabase } from "@/lib/supabase/server";
import { mergeReview, type ReviewedStudy, type SectionRow, type VerseDecision } from "./merge";

/** Approved sections and verse decisions for a surah, as readers may see them (RLS: approved only). */
export async function getReviewRows(surah: number): Promise<{ sections: SectionRow[]; decisions: VerseDecision[] }> {
  const db = await getSupabase();
  if (!db) return { sections: [], decisions: [] };
  const [sections, decisions] = await Promise.all([
    db.from("surah_sections").select("from_ayah,to_ayah,kind,title_ar,title_en,note,version").eq("surah", surah).eq("status", "approved"),
    db.from("verse_classifications").select("ayah,status,primary_kind,secondary_kinds,note").eq("surah", surah),
  ]);
  return { sections: (sections.data ?? []) as SectionRow[], decisions: (decisions.data ?? []) as VerseDecision[] };
}

/** The surah study with reviewers' decisions applied over the computed proposal. */
export async function getReviewedStudy(surah: number): Promise<ReviewedStudy> {
  const [study, rows] = await Promise.all([getSurahStudy(surah), getReviewRows(surah)]);
  return mergeReview(study, rows.sections, rows.decisions);
}
