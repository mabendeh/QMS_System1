import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { CuratedWord } from "@/lib/analysis/curated";
import type { Plan } from "@/lib/billing/plans";
import { countArgs, formatNumber, particleHref, verseHref } from "@/lib/format";
import { getRoot, resolveLocations } from "@/lib/quran/data";
import { describeSegment, spacedRoot, type ParsedWord } from "@/lib/quran/morphology";

/** Particle segments link to their particle page (lemma, or written form where the corpus gives none). */
const segParticleHref = (s: ParsedWord["segments"][number]) =>
  s.coarse === "P" ? particleHref(s.pos, s.lemma ?? s.form) : null;
import { LockedNotice, Notice, SectionTitle } from "../ui";
import { ClaimList } from "./ClaimList";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(7rem,10rem)_1fr] gap-3 border-b border-line/70 py-2.5 last:border-0">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

export async function WordAnalysis({
  word,
  curated,
  plan,
  parallel,
  upgradePlanName,
}: {
  word: ParsedWord;
  curated?: CuratedWord;
  plan: Plan;
  parallel: boolean;
  upgradePlanName: string;
}) {
  const locale = (await getLocale()) as "ar" | "en";
  const t = await getTranslations("verse.analysis");
  const stem = word.stem;

  const rootEntry = word.root ? await getRoot(word.root) : undefined;
  const otherLocs = rootEntry?.locs.filter((l) => l !== word.location) ?? [];
  const limit = plan.entitlements.rootOccurrences;
  // Server-side enforcement: locked occurrences are never sent to the browser.
  const shownLocs = limit === null ? otherLocs : otherLocs.slice(0, limit);
  const occurrences = await resolveLocations(shownLocs.slice(0, 200));

  return (
    <section aria-labelledby="word-analysis" className="paper p-5 sm:p-6" data-testid="word-analysis">
      <SectionTitle>
        <span id="word-analysis">{t("heading")}</span>
      </SectionTitle>

      <p className="quran text-center text-5xl text-emerald-950" lang="ar">
        {word.text}
      </p>

      <dl className="mt-4">
        <Row label={t("root")}>
          {word.root ? (
            <Link href={`/root/${encodeURIComponent(word.root)}`} className="ar-inline text-lg font-medium text-emerald-800 underline underline-offset-4" lang="ar">
              {spacedRoot(word.root)}
            </Link>
          ) : (
            <span className="text-ink-soft">{t("noRoot")}</span>
          )}
        </Row>
        {word.lemma ? (
          <Row label={t("lemma")}>
            <span className="ar-inline text-lg" lang="ar">{word.lemma}</span>
          </Row>
        ) : null}
        <Row label={t("pos")}>{stem.posTerm[locale]}</Row>
        <Row label={t("morphology")}>{describeSegment(stem, locale)}</Row>
        {stem.verbForm ? (
          <Row label={t("pattern")}>
            {locale === "ar" ? "" : `Form ${stem.verbForm.roman} · `}
            <span className="ar-inline" lang="ar">{stem.verbForm.pattern}</span>
            {locale === "ar" ? ` (${stem.verbForm.roman})` : ""}
          </Row>
        ) : null}
        {stem.family ? <Row label="">{t("family", { family: stem.family })}</Row> : null}
        <Row label={t("segments")}>
          <ol className="flex flex-wrap gap-2" dir="rtl">
            {word.segments.map((s, i) => (
              <li key={i} className="rounded-lg border border-line bg-ivory px-2.5 py-1.5 text-center">
                <span className="quran block text-2xl leading-snug" lang="ar">{s.form}</span>
                <span className="block text-xs text-ink-soft" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
                  {s.isPrefix ? t("segmentPrefix") : s.isSuffix ? t("segmentSuffix") : t("segmentStem")} ·{" "}
                  {describeSegment(s, locale)}
                </span>
                {segParticleHref(s) ? (
                  <Link href={segParticleHref(s)!} className="block text-xs text-emerald-700 underline underline-offset-2">
                    {t("particleLink")}
                  </Link>
                ) : null}
                {s.unknown.length ? (
                  <span className="block font-mono text-[10px] text-ink-soft" dir="ltr" title={t("unknownTags")}>
                    {s.unknown.join(" ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </Row>
      </dl>
      <p className="mt-3 text-xs text-ink-soft">{t("sourceCorpus")}</p>
      <Notice>{t("distinguish")}</Notice>

      {curated ? (
        <div className="mt-6 space-y-6">
          <div>
            <h3 className="font-display mb-2 text-lg text-emerald-900">{t("irab")}</h3>
            <p className="rounded-xl bg-emerald-50 p-4 text-ink">{curated.irab[locale]}</p>
            {parallel ? (
              <p className="mt-2 text-sm text-ink-soft" lang={locale === "ar" ? "en" : "ar"} dir={locale === "ar" ? "ltr" : "rtl"}>
                {curated.irab[locale === "ar" ? "en" : "ar"]}
              </p>
            ) : null}
          </div>
          {curated.lexical.length ? (
            <div>
              <h3 className="font-display mb-2 text-lg text-emerald-900">{t("lexical")}</h3>
              <ClaimList claims={curated.lexical} parallel={parallel} />
            </div>
          ) : null}
          {curated.contextual.length ? (
            <div>
              <h3 className="font-display mb-2 text-lg text-emerald-900">{t("contextual")}</h3>
              <ClaimList claims={curated.contextual} parallel={parallel} />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-6">
          <Notice tone="warn">{t("noCuratedWord")}</Notice>
        </div>
      )}

      {word.root && rootEntry ? (
        <div className="mt-8">
          <h3 className="font-display text-lg text-emerald-900">{t("occurrences")}</h3>
          <p className="text-sm text-ink-soft">{t("occurrencesCount", countArgs(locale, rootEntry.count))}</p>
          <ul className="mt-3 divide-y divide-line/70">
            {occurrences.map((o) => {
              const [s, a, w] = o.location.split(":").map(Number);
              return (
                <li key={o.location} className="flex items-baseline gap-3 py-2">
                  <Link href={verseHref(s, a, w)} className="shrink-0 text-sm tabular-nums text-emerald-700 underline underline-offset-4" dir="ltr">
                    {s}:{a}
                  </Link>
                  <span className="quran text-xl" lang="ar">{o.word.text}</span>
                  <span className="ar-inline text-xs text-ink-soft" lang="ar">{o.word.lemma}</span>
                </li>
              );
            })}
          </ul>
          {limit !== null && otherLocs.length > limit ? (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-ink-soft">
                {t("showingFirst", { shown: formatNumber(locale, limit), total: formatNumber(locale, otherLocs.length) })}
              </p>
              <LockedNotice plan={upgradePlanName} />
            </div>
          ) : null}
          <Link href={`/root/${encodeURIComponent(word.root)}`} className="mt-3 inline-block text-sm text-emerald-700 underline underline-offset-4">
            {t("exploreRoot")} →
          </Link>
        </div>
      ) : null}
    </section>
  );
}
