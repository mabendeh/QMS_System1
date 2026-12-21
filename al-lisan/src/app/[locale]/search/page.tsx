import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Container, inputClass } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { countArgs, formatNumber, verseHref } from "@/lib/format";
import { getSurahs, getVerse, search } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";

export async function generateMetadata({ params }: PageProps<"/[locale]/search">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "search" });
  return { title: t("title") };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/search">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("search");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 200) : "";
  const results = q ? await search(q) : [];
  const surahs = await getSurahs();
  const name = (n: number) => (locale === "ar" ? `سورة ${surahs[n - 1].nameAr}` : surahs[n - 1].transliteration);
  const verseTexts = await Promise.all(
    results.map((r) => (r.kind === "verse" || r.kind === "text" ? getVerse(r.surah, r.ayah) : undefined)),
  );

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <form action="" method="get" role="search" className="mt-6 flex max-w-2xl gap-2">
        <label htmlFor="q" className="sr-only">{t("title")}</label>
        <input id="q" name="q" defaultValue={q} placeholder={t("placeholder")} className={inputClass} autoComplete="off" />
        <button type="submit" className={buttonClass}>{t("submit")}</button>
      </form>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">{t("hint")}</p>

      {q ? (
        <section className="mt-8" aria-live="polite">
          <p className="text-sm text-ink-soft" data-testid="result-count">{t("results", countArgs(locale, results.length))}</p>
          <ul className="mt-4 space-y-3">
            {results.map((r, i) => {
              const kindLabel = t(`kinds.${r.kind}`);
              if (r.kind === "surah")
                return (
                  <li key={`s${r.surah}`} className="paper p-4">
                    <span className="text-xs text-gold">{kindLabel}</span>{" "}
                    <Link href={`/quran/${r.surah}`} className="font-medium text-emerald-800 underline underline-offset-4">
                      {formatNumber(locale, r.surah)}. {name(r.surah)}
                    </Link>
                  </li>
                );
              if (r.kind === "root")
                return (
                  <li key={`r${r.root}`} className="paper p-4">
                    <span className="text-xs text-gold">{kindLabel}</span>{" "}
                    <Link href={`/root/${encodeURIComponent(r.root)}`} className="ar-inline text-lg font-medium text-emerald-800 underline underline-offset-4" lang="ar">
                      {spacedRoot(r.root)}
                    </Link>{" "}
                    <span className="text-sm text-ink-soft">{t("rootCount", { count: formatNumber(locale, r.count) })}</span>
                  </li>
                );
              const v = verseTexts[i];
              const matched = r.kind === "text" ? new Set(r.matchedWords) : new Set<number>();
              return (
                <li key={`v${r.surah}:${r.ayah}`} className="paper p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Link href={verseHref(r.surah, r.ayah, r.kind === "text" ? r.matchedWords[0] : undefined)} className="text-sm text-emerald-700 underline underline-offset-4">
                      {name(r.surah)} <span dir="ltr">{r.surah}:{r.ayah}</span>
                    </Link>
                    <span className="text-xs text-gold">{kindLabel}</span>
                  </div>
                  <p className="quran mt-2 text-2xl" lang="ar">
                    {v?.words.map((w, wi) => (
                      <span key={w.location} className={matched.has(wi + 1) ? "rounded bg-gold-50 px-0.5 text-emerald-800 ring-1 ring-gold-soft" : ""}>
                        {w.text}{" "}
                      </span>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </Container>
  );
}
