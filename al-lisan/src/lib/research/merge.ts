import type { VerseType } from "@/lib/quran/verse-type-meta";
import type { Classified, Segment, SurahStudy } from "@/lib/quran/verse-types";

export type SectionRow = { from_ayah: number; to_ayah: number; kind: VerseType; title_ar: string | null; title_en: string | null; note: string | null; version: number };
export type VerseDecision = { ayah: number; status: "approved" | "rejected"; primary_kind: VerseType | null; secondary_kinds: VerseType[]; note: string | null };

export type ReviewedClassified = Classified & { review: "approved" | "rejected" | null; note: string | null };
export type ReviewedSegment = Segment & { title: { ar: string; en: string } | null; reviewed: boolean; note: string | null };
export type ReviewedStudy = Omit<SurahStudy, "verses" | "segments"> & { verses: ReviewedClassified[]; segments: ReviewedSegment[]; sectionsVersion: number | null };

/**
 * A reviewer's decisions take precedence over the computed proposal: an approved verse kind
 * replaces the computed one, a rejected one is flagged; an approved division of the surah
 * replaces the computed passages, and any verses it leaves uncovered keep the computed ones.
 * The deciding words stay visible either way, and every item says whether a person reviewed it.
 */
export function mergeReview(study: SurahStudy, sections: SectionRow[], decisions: VerseDecision[]): ReviewedStudy {
  const byAyah = new Map(decisions.map((d) => [d.ayah, d]));
  const verses: ReviewedClassified[] = study.verses.map((v) => {
    const d = byAyah.get(v.ayah);
    if (!d) return { ...v, review: null, note: null };
    if (d.status === "approved" && d.primary_kind) return { ...v, type: d.primary_kind, secondary: d.secondary_kinds.filter((k) => k !== d.primary_kind), review: "approved", note: d.note };
    return { ...v, review: "rejected", note: d.note };
  });
  const mix = Object.fromEntries(Object.keys(study.mix).map((k) => [k, 0])) as SurahStudy["mix"];
  for (const v of verses) mix[v.type]++;

  const total = study.verses.length;
  const approved = sections.filter((s) => s.from_ayah >= 1 && s.to_ayah <= total).sort((a, b) => a.from_ayah - b.from_ayah);
  const segments: ReviewedSegment[] = [];
  const computed = study.segments;
  let next = 1;
  const fill = (upTo: number) => {
    for (const g of computed) {
      if (g.to < next || g.from > upTo) continue;
      const from = Math.max(g.from, next), to = Math.min(g.to, upTo);
      segments.push({ ...g, from, to, title: null, reviewed: false, note: null });
    }
  };
  for (const s of approved) {
    if (s.from_ayah < next) continue; // overlapping rows: the earlier wins
    if (s.from_ayah > next) fill(s.from_ayah - 1);
    const inside = verses.slice(s.from_ayah - 1, s.to_ayah);
    segments.push({
      from: s.from_ayah,
      to: s.to_ayah,
      type: s.kind,
      triggers: [...new Set(inside.filter((v) => v.type === s.kind).flatMap((v) => v.triggers))].slice(0, 4),
      names: [...new Set(inside.flatMap((v) => v.names))].slice(0, 6),
      title: s.title_ar || s.title_en ? { ar: s.title_ar ?? s.title_en ?? "", en: s.title_en ?? s.title_ar ?? "" } : null,
      reviewed: true,
      note: s.note,
    });
    next = s.to_ayah + 1;
  }
  if (next <= total) fill(total);
  return { ...study, verses, mix, segments, sectionsVersion: approved.length ? Math.max(...approved.map((s) => s.version)) : null };
}
