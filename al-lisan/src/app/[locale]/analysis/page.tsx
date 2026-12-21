import { getTranslations, setRequestLocale } from "next-intl/server";
import { AnalysisView } from "@/components/analysis/AnalysisView";
import { buttonClass, Container, inputClass, Notice } from "@/components/ui";
import { isAIConfigured } from "@/lib/ai";
import { normalizeParams, reportKey } from "@/lib/analysis/report";
import { buildAnalysisInput, getVerseCounts } from "@/lib/analysis/report-input";
import { getStoredReport, getVerifiedPassages } from "@/lib/analysis/report-store";
import { getSurahs } from "@/lib/quran/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";

type Props = PageProps<"/[locale]/analysis">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "analysis" });
  return { title: t("title") };
}

/**
 * Multi-layer analysis of a verse, a passage or a whole surah.
 * /analysis?surah=96&from=1&to=5&window=3&depth=deep&lenses=1&strict=1  (scope=surah selects the whole surah)
 */
export default async function AnalysisPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("analysis");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const verseCounts = await getVerseCounts();
  const surahs = await getSurahs();

  const requested = one(sp.surah) !== undefined;
  const surahNum = Number(one(sp.surah));
  const whole = one(sp.scope) === "surah" && surahNum >= 1 && surahNum <= 114;
  const p = requested
    ? normalizeParams(
        {
          surah: one(sp.surah),
          from: whole ? "1" : one(sp.from),
          to: whole ? String(verseCounts[surahNum - 1]) : one(sp.to),
          window: one(sp.window),
          depth: one(sp.depth),
          // An unchecked box is simply absent from a submitted form: read that as "off".
          lenses: one(sp.submitted) ? (one(sp.lenses) ?? "0") : one(sp.lenses),
          strict: one(sp.submitted) ? (one(sp.strict) ?? "0") : one(sp.strict),
          locale,
        },
        verseCounts,
      )
    : null;

  const input = p ? await buildAnalysisInput(p, { passages: await getVerifiedPassages() }) : null;
  const stored = p && input ? await getStoredReport(p) : null;
  const user = await getCurrentUser();
  const canGenerate = Boolean(user) || (!isSupabaseConfigured() && process.env.AI_ALLOW_ANONYMOUS === "true");

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>

      <form method="get" className="paper mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4 print:hidden">
        <input type="hidden" name="submitted" value="1" />
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block text-ink-soft">{t("form.surah")}</span>
          <select name="surah" defaultValue={p?.surah ?? 1} className={inputClass}>
            {surahs.map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {locale === "ar" ? s.nameAr : s.transliteration} ({s.verses})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-ink-soft">{t("form.from")}</span>
          <input name="from" type="number" min={1} max={286} defaultValue={p?.from ?? 1} className={inputClass} dir="ltr" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-ink-soft">{t("form.to")}</span>
          <input name="to" type="number" min={1} max={286} defaultValue={p?.to ?? ""} placeholder={t("form.toHint")} className={inputClass} dir="ltr" />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm sm:col-span-2">
          <input type="checkbox" name="scope" value="surah" defaultChecked={input?.facts.kind === "surah"} /> {t("form.wholeSurah")}
        </label>
        <details className="text-sm sm:col-span-2 lg:col-span-4">
          <summary className="cursor-pointer text-emerald-800">{t("form.advanced")}</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block text-ink-soft">{t("form.window")}</span>
            <select name="window" defaultValue={p?.window ?? 3} className={inputClass}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-ink-soft">{t("form.depth")}</span>
            <select name="depth" defaultValue={p?.depth ?? "deep"} className={inputClass}>
              <option value="quick">{t("depth.quick")}</option>
              <option value="deep">{t("depth.deep")}</option>
              <option value="research">{t("depth.research")}</option>
            </select>
          </label>
          <div className="space-y-2 text-sm sm:col-span-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="lenses" value="1" defaultChecked={p?.lenses ?? true} /> {t("form.lenses")}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="strict" value="1" defaultChecked={p?.strict ?? true} /> {t("form.strict")}
            </label>
          </div>
          </div>
        </details>
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="submit" className={buttonClass}>{t("form.submit")}</button>
        </div>
      </form>

      <div className="mt-6">
        {!requested ? (
          <Notice>{t("pick")}</Notice>
        ) : !p || !input ? (
          <Notice tone="warn">{t("badRange")}</Notice>
        ) : (
          <AnalysisView key={reportKey(p)} params={p} facts={input.facts} initial={stored} canGenerate={canGenerate} aiConfigured={isAIConfigured()} />
        )}
      </div>
    </Container>
  );
}
