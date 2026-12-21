"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { SECTION_CATEGORY, SECTION_KEYS, type StoredVerseAnalysis } from "@/lib/analysis/verse-analysis";
import { buttonClass, Card, EvidenceBadge, Notice, SectionTitle } from "../ui";

type Props = {
  surah: number;
  ayah: number;
  locale: "ar" | "en";
  initial: StoredVerseAnalysis | null;
  signedIn: boolean;
  aiConfigured: boolean;
};

/**
 * The five-part analysis of a verse (words, particles, context, occasion of revelation,
 * practical application). Shows the saved analysis if one exists; otherwise offers to
 * generate it through /api/verse-analysis. Nothing is shown unless the server returned it.
 */
export function VerseAnalysis({ surah, ayah, locale, initial, signedIn, aiConfigured }: Props) {
  const t = useTranslations("verse.ai");
  const [analysis, setAnalysis] = useState(initial);
  const [state, setState] = useState<"idle" | "loading">("idle");
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setState("loading");
    setError(null);
    try {
      const res = await fetch("/api/verse-analysis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ surah, ayah, locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.analysis) setAnalysis(data.analysis);
      else if (data.error === "quota_exceeded") setError(t("quotaExceeded"));
      else if (data.error === "unauthorized") setError(t("signInRequired"));
      else if (data.error === "ai_not_configured" || data.error === "usage_metering_not_configured") setError(t("notConfigured"));
      else setError(t("error"));
    } catch {
      setError(t("error"));
    }
    setState("idle");
  }

  return (
    <Card className="mt-6" data-testid="verse-analysis">
      <SectionTitle sub={t("lead")}>{t("heading")}</SectionTitle>

      {analysis ? (
        <>
          <Notice tone="warn">{analysis.verification === "reviewed" ? t("reviewed") : t("disclaimer")}</Notice>
          <div className="mt-5 space-y-6">
            {SECTION_KEYS.map((key) => (
              <section key={key} data-section={key}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg text-emerald-900">{t(`sections.${key}`)}</h3>
                  <EvidenceBadge category={SECTION_CATEGORY[key]} />
                </div>
                {key === "occasion" ? (
                  <>
                    <p className="mt-1 text-xs text-ink-soft">
                      {analysis.sections.occasion.status === "reported" ? t("occasionReported") : t("occasionNone")}
                    </p>
                    <p className="mt-2 whitespace-pre-line leading-relaxed text-ink">{analysis.sections.occasion.text}</p>
                  </>
                ) : (
                  <p className="mt-2 whitespace-pre-line leading-relaxed text-ink">{analysis.sections[key]}</p>
                )}
              </section>
            ))}
          </div>
          <p className="mt-5 text-xs text-ink-soft" dir="ltr">{analysis.model}</p>
        </>
      ) : !aiConfigured ? (
        <Notice>{t("notConfigured")}</Notice>
      ) : !signedIn ? (
        <Notice>
          {t("signInRequired")}{" "}
          <Link href="/auth/login" className="font-medium text-emerald-700 underline underline-offset-4">
            {t("signIn")}
          </Link>
        </Notice>
      ) : (
        <div className="space-y-3">
          <ul className="list-disc space-y-1 ps-6 text-sm text-ink-soft">
            {SECTION_KEYS.map((key) => (
              <li key={key}>{t(`sections.${key}`)}</li>
            ))}
          </ul>
          <button type="button" onClick={generate} disabled={state === "loading"} className={buttonClass}>
            {state === "loading" ? t("generating") : t("generate")}
          </button>
          {state === "loading" ? <p role="status" className="text-sm text-ink-soft">{t("wait")}</p> : null}
        </div>
      )}
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
    </Card>
  );
}
