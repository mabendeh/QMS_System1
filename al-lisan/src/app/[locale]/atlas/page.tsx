import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { categoryVerses, coverage } from "@/lib/atlas/index";
import { ALL_CONCEPTS, CATEGORIES } from "@/lib/atlas/taxonomy";
import { toArabicDigits } from "@/lib/quran/arabic";

type Props = PageProps<"/[locale]/atlas">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "atlas" });
  return { title: t("eyebrow"), description: t("lead") };
}

/** The Topic Atlas: main topics as entry points into the Quran. */
export default async function AtlasPage({ params }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("atlas");
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : x.toLocaleString("en"));
  const cov = await coverage();
  const counts = await Promise.all(CATEGORIES.map((c) => categoryVerses(c.id).then((v) => v.length)));
  const pct = (x: number) => n(Math.round((x / cov.verses) * 1000) / 10);
  const other = locale === "ar" ? "en" : "ar";

  return (
    <Container className="py-10">
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t("sub", { surahs: n(114), concepts: n(ALL_CONCEPTS.length), cats: n(CATEGORIES.length) })}</p>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="atlas-categories">
        {CATEGORIES.map((c, i) => (
          <li key={c.id}>
            <Link href={`/atlas/${c.id}`} className="group flex h-full flex-col rounded-2xl border border-line bg-paper p-5 transition-shadow hover:border-gold-soft hover:shadow-[0_14px_30px_-26px_rgba(8,38,28,0.7)]">
              <span aria-hidden className="grid size-11 place-items-center rounded-xl bg-emerald-900 text-xl text-gold-soft">{c.icon}</span>
              <span className="mt-3 font-display text-xl text-emerald-950">{c.name[locale]}</span>
              <span className="text-sm text-ink-soft" lang={other}>{c.name[other]}</span>
              <span className="mt-2 flex-1 text-sm leading-6 text-ink-soft">{c.blurb[locale]}</span>
              <span className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-soft">
                <span>{t("concepts", { n: n(c.concepts.length) })} · {t("versesN", { n: n(counts[i]) })}</span>
                <span className="font-semibold text-emerald-800 group-hover:underline">{t("explore")} {locale === "ar" ? "←" : "→"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="rounded-2xl border border-line bg-paper p-5" data-testid="atlas-coverage">
          <h2 className="font-display text-xl text-emerald-950">{t("coverageTitle")}</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt>{t("coverageLinked")}</dt><dd className="tabular-nums font-semibold">{n(cov.linked)} <span className="font-normal text-ink-soft">({pct(cov.linked)}٪)</span></dd></div>
            <div className="flex justify-between gap-3"><dt>{t("coverageUnlinked")}</dt><dd className="tabular-nums font-semibold">{n(cov.unlinked)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{t("coverageReviewed")}</dt><dd className="tabular-nums font-semibold">{n(0)}</dd></div>
          </dl>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/60"><div className="h-full bg-emerald-700" style={{ width: `${(cov.linked / cov.verses) * 100}%` }} /></div>
          <p className="mt-3 text-xs leading-5 text-ink-soft">{t("coverageNote")}</p>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-display text-xl text-emerald-950">{t("method")}</h2>
          <p className="mt-2 text-sm leading-7 text-ink-soft">{t("methodText")}</p>
        </div>
      </section>
    </Container>
  );
}
