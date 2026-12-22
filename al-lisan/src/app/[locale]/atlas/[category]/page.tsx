import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SurahStrip } from "@/components/atlas/SurahStrip";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { categoryVerses, conceptStats, perSurah } from "@/lib/atlas/index";
import { categoryById } from "@/lib/atlas/taxonomy";
import { toArabicDigits } from "@/lib/quran/arabic";
import { getSurahs } from "@/lib/quran/data";

type Props = PageProps<"/[locale]/atlas/[category]">;

export async function generateMetadata({ params }: Props) {
  const { locale, category } = await params;
  const cat = categoryById.get(category);
  return { title: cat ? cat.name[locale as "ar" | "en"] : undefined };
}

/** One main topic: its concepts (numbered, with counts), its spread over the surahs, and what is still under research. */
export default async function CategoryPage({ params }: Props) {
  const { locale: loc, category } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const cat = categoryById.get(category);
  if (!cat) notFound();
  const t = await getTranslations("atlas");
  const tn = await getTranslations("common");
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : x.toLocaleString("en"));
  const surahs = await getSurahs();
  const names = surahs.map((s) => (locale === "ar" ? s.nameAr : s.transliteration));
  const stats = await Promise.all(cat.concepts.map((c) => conceptStats(c.id)));
  const verses = await categoryVerses(cat.id);
  const strip = await perSurah(verses);
  const max = Math.max(...stats.map((s) => s.verses));
  const other = locale === "ar" ? "en" : "ar";

  return (
    <Container className="py-10">
      <Link href="/atlas" className="text-sm text-emerald-800 hover:underline">{locale === "ar" ? "→" : "←"} {t("backAll")}</Link>
      <div className="mt-4 flex items-start gap-4">
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-900 text-2xl text-gold-soft">{cat.icon}</span>
        <div className="min-w-0">
          <h1 className="font-display text-3xl text-emerald-950 sm:text-4xl">{cat.name[locale]}</h1>
          <p className="text-ink-soft" lang={other}>{cat.name[other]}</p>
          <p className="mt-2 max-w-3xl text-ink-soft">{cat.blurb[locale]}</p>
          <p className="mt-1 text-sm text-ink-soft">{t("versesN", { n: n(verses.length) })} · {t("concepts", { n: n(cat.concepts.length) })} · <span className="rounded-full bg-gold-50 px-2 py-0.5 text-xs ring-1 ring-gold-soft">{t("statusComputed")}</span></p>
        </div>
      </div>

      <h2 className="mt-8 font-display text-2xl text-emerald-950">{t("subtopics")}</h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-2" data-testid="atlas-concepts">
        {cat.concepts.map((c, i) => {
          const s = stats[i];
          return (
            <li key={c.id}>
              <Link href={`/atlas/${cat.id}/${c.id.split(".")[1]}`} className="flex h-full items-start gap-3 rounded-2xl border border-line bg-paper p-4 hover:border-gold-soft">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200">{n(i + 1)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-emerald-950">{c.name[locale]}</span>
                  <span className="block text-xs text-ink-soft" lang={other}>{c.name[other]}</span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line/50"><span className="block h-full rounded-full bg-emerald-700" style={{ width: `${Math.max(2, (s.verses / max) * 100)}%` }} /></span>
                  <span className="mt-1 block text-xs text-ink-soft">{t("versesN", { n: n(s.verses) })} · {t("surahsN", { n: n(s.surahs) })}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      <section className="mt-8 rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-display text-xl text-emerald-950">{t("distribution")}</h2>
        <p className="mb-3 text-xs text-ink-soft">{t("distributionNote")}</p>
        <SurahStrip counts={strip} names={names} label={(_, k) => t("versesN", { n: n(k) })} />
      </section>

      {cat.deferred.length ? (
        <section className="mt-6 rounded-2xl border border-dashed border-line p-5">
          <h2 className="font-display text-lg text-emerald-950">{t("deferred")}</h2>
          <p className="text-xs text-ink-soft">{t("deferredNote")}</p>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-ink-soft">{cat.deferred.map((x) => <li key={x.en}>{x[locale]}</li>)}</ul>
        </section>
      ) : null}

      {cat.id === "language" ? (
        <section className="mt-6 rounded-2xl border border-line bg-paper p-5 text-sm">
          <h2 className="font-display text-lg text-emerald-950">{t("tools")}</h2>
          <p className="text-ink-soft">{t("toolsText")}</p>
          <p className="mt-2 flex flex-wrap gap-2">
            <Link href="/particles" className="rounded-full border border-line px-3 py-1 hover:border-emerald-600">{tn("nav.particles")}</Link>
            <Link href="/patterns" className="rounded-full border border-line px-3 py-1 hover:border-emerald-600">{tn("nav.patterns")}</Link>
            <Link href="/concordance" className="rounded-full border border-line px-3 py-1 hover:border-emerald-600">{tn("nav.concordance")}</Link>
          </p>
        </section>
      ) : null}
    </Container>
  );
}
