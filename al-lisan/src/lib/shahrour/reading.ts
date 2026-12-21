import "server-only";
import { getVersePassages } from "@/lib/analysis/report-store";
import { getVerse } from "@/lib/quran/data";
import type { ShahrourPanel } from "@/components/tafsir/TafsirPanel";
import { conceptsFor, SUMMARY_STATUS, WORKS } from "./library";

/** Shown in the tab when no verified passage discusses the verse: what follows is a summary of his concepts, not his words. */
export const NO_PASSAGE = {
  ar: "لا يتوفر لدينا نص موثق من كتب الدكتور محمد شحرور يتناول هذه الآية تحديداً. ما يلي ملخص تحريري لمفاهيم من منهجه تتصل بألفاظها، وليس اقتباساً منه ولا قولاً منسوباً إليه في هذه الآية.",
  en: "We hold no verified text of Dr. Muhammad Shahrour's books that discusses this verse specifically. What follows is an editorial summary of concepts of his method that bear on its words, not a quotation of him nor a position attributed to him about this verse.",
};

/**
 * What the platform can honestly show of Shahrour's reading of one verse: his verified
 * passages that discuss it (book, edition, page), and the concepts of his framework that the
 * verse touches, labelled as editorial summaries. Nothing is generated.
 */
export async function getShahrourReading(surah: number, ayah: number): Promise<ShahrourPanel | null> {
  const verse = await getVerse(surah, ayah);
  if (!verse) return null;
  const key = `${surah}:${ayah}`;
  const passages = await getVersePassages(key);
  const concepts = conceptsFor(verse.words.map((w) => ({ root: w.root ?? null, lemma: w.lemma ?? null })), [key]);
  return {
    passages: passages.map((p) => ({
      id: p.id,
      work: WORKS.find((w) => w.id === p.work)?.title ?? { ar: p.work, en: p.work },
      edition: p.edition,
      chapter: p.chapter,
      page: p.page,
      quotation: p.quotation,
      summary: p.summary,
    })),
    concepts: concepts.map((c) => ({ id: c.id, term: c.term, summary: c.shahrour })),
    noSource: NO_PASSAGE,
    status: SUMMARY_STATUS,
  };
}
