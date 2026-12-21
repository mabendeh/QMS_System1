import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container, Notice, SectionTitle } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { countArgs, formatNumber, formatPercent, patternHref } from "@/lib/format";
import { getSurahs } from "@/lib/quran/data";
import { spacedRoot } from "@/lib/quran/morphology";
import { getPatterns, pairId } from "@/lib/quran/patterns";
import type { Refrain } from "@/lib/quran/patterns-build";

export async function generateMetadata({ params }: PageProps<"/[locale]/patterns">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "patterns" });
  return { title: t("title") };
}

export default async function PatternsPage({ params }: PageProps<"/[locale]/patterns">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("patterns");
  const p = await getPatterns();
  const surahs = await getSurahs();
  const name = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);

  const frequent = p.refrains.filter((r) => r.count >= 3);
  const twice = p.refrains.filter((r) => r.count < 3);
  const uniform = p.endings.filter((e) => e.share === 1);

  const refrainItem = (r: Refrain) => (
    <li key={r.id} className="py-3">
      <Link href={patternHref("refrain", r.id)} className="quran block text-xl hover:text-emerald-800" lang="ar">
        {r.text}
      </Link>
      <p className="mt-1 text-xs text-ink-soft">
        {t("times", countArgs(locale, r.count))} · {t("surahs", countArgs(locale, r.surahs))} · <span dir="ltr">{r.verses[0]}</span>
      </p>
    </li>
  );

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <div className="mt-5 max-w-3xl">
        <Notice tone="warn">
          <strong className="block font-medium">{t("honestyTitle")}</strong>
          {t("honesty")}
        </Notice>
      </div>

      <div className="mt-8 space-y-6">
        <Card data-testid="patterns-refrains">
          <SectionTitle sub={t("refrainsNote")}>{t("refrains")}</SectionTitle>
          <ul className="divide-y divide-line/70">{frequent.map(refrainItem)}</ul>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-emerald-700">
              {t("refrainsMore")} ({formatNumber(locale, twice.length)})
            </summary>
            <ul className="divide-y divide-line/70">{twice.map(refrainItem)}</ul>
          </details>
        </Card>

        <Card data-testid="patterns-phrases">
          <SectionTitle sub={t("phrasesNote")}>{t("phrases")}</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {p.phrases.map((ph) => (
              <li key={ph.id}>
                <Link
                  href={patternHref("phrase", ph.id)}
                  className="inline-flex items-baseline gap-2 rounded-full border border-line bg-ivory px-3 py-0.5 hover:border-gold-soft"
                >
                  <span className="quran text-lg leading-normal" lang="ar">{ph.text}</span>
                  <span className="text-xs text-ink-soft tabular-nums">{formatNumber(locale, ph.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card data-testid="patterns-pairs">
          <SectionTitle sub={t("pairsNote")}>{t("pairs")}</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {p.rootPairs.map((rp) => (
              <li key={pairId(rp)}>
                <Link
                  href={patternHref("pair", pairId(rp))}
                  className="inline-flex items-baseline gap-2 rounded-full border border-line bg-ivory px-3 py-1 hover:border-gold-soft"
                >
                  <span className="ar-inline text-base" lang="ar">{spacedRoot(rp.a)} + {spacedRoot(rp.b)}</span>
                  <span className="text-xs text-ink-soft tabular-nums">{formatNumber(locale, rp.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card data-testid="patterns-endings">
          <SectionTitle sub={t("endingsNote")}>{t("endings")}</SectionTitle>
          <p className="text-sm">
            <span className="font-medium text-emerald-900">{t("uniform")}: </span>
            {uniform.map((e, i) => (
              <span key={e.surah}>
                {i > 0 ? (locale === "ar" ? "، " : ", ") : ""}
                <Link href={`/quran/${e.surah}`} className="text-emerald-700 underline underline-offset-4">{name(e.surah)}</Link>{" "}
                (<span className="ar-inline" lang="ar">{e.top[0].letter}</span>)
              </span>
            ))}
          </p>
          <div className="mt-4 max-h-[28rem] overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-ivory text-start text-xs text-ink-soft">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{t("surah")}</th>
                  <th className="px-3 py-2 text-start font-medium">{t("letters")}</th>
                  <th className="px-3 py-2 text-end font-medium">{t("share")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {p.endings.map((e) => (
                  <tr key={e.surah}>
                    <td className="px-3 py-1.5">
                      <Link href={`/quran/${e.surah}`} className="hover:text-emerald-800">
                        <span className="text-ink-soft tabular-nums">{formatNumber(locale, e.surah)}.</span> {name(e.surah)}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5">
                      {e.top.map((l) => (
                        <span key={l.letter} className="me-3 inline-flex items-baseline gap-1">
                          <span className="ar-inline text-base" lang="ar">{l.letter}</span>
                          <span className="text-xs text-ink-soft tabular-nums">{formatNumber(locale, l.count)}</span>
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-1.5 text-end tabular-nums">{formatPercent(locale, e.share)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
