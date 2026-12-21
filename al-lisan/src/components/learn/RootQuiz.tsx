"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { formatNumber, verseHref } from "@/lib/format";
import type { QuizQuestion } from "@/lib/learn/quiz";
import { buttonClass, buttonGhostClass } from "../ui";

type Result = {
  score: number;
  total: number;
  saved: boolean;
  signedIn: boolean;
  results: { location: string; given: string | null; correct: string; ok: boolean }[];
};

const spaced = (root: string) => [...root].join(" ");

export function RootQuiz({ surah, seed, questions }: { surah: number; seed: number; questions: QuizQuestion[] }) {
  const t = useTranslations("learn");
  const locale = useLocale();
  const router = useRouter();
  const [answers, setAnswers] = useState<(string | null)[]>(() => questions.map(() => null));
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle");
  const complete = answers.every((a) => a !== null);

  async function submit() {
    setStatus("checking");
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ surah, seed, answers }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setResult((await res.json()) as Result);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="mt-4">
      <ol className="space-y-6">
        {questions.map((q, i) => {
          const r = result?.results[i];
          return (
            <li key={q.location} className="rounded-xl border border-line bg-ivory p-4" data-testid="quiz-question">
              <p className="text-xs text-ink-soft">
                {t("question", { n: formatNumber(locale, i + 1), total: formatNumber(locale, questions.length) })} ·{" "}
                {t("inVerse", { ref: `${q.surah}:${q.ayah}` })}
              </p>
              <p className="quran mt-1 text-2xl text-ink-soft" lang="ar">
                {q.verseWords.map((w, j) => (
                  <span key={j} className={j + 1 === q.wordIndex ? "rounded-lg bg-gold-50 px-1 text-emerald-900 ring-1 ring-gold-soft" : ""}>
                    {w}{" "}
                  </span>
                ))}
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={q.word}>
                {q.options.map((opt) => {
                  const selected = answers[i] === opt;
                  // exactly one visual state per option
                  const tone = r
                    ? opt === r.correct
                      ? "border-emerald-800 bg-emerald-800 text-ivory"
                      : selected
                        ? "border-danger bg-paper text-danger line-through"
                        : "border-line bg-paper opacity-60"
                    : selected
                      ? "border-emerald-700 bg-emerald-50"
                      : "border-line bg-paper hover:border-gold-soft";
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={Boolean(result)}
                      onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? opt : x)))}
                      className={`ar-inline rounded-full border px-4 py-1.5 text-lg transition ${tone}`}
                      lang="ar"
                    >
                      {spaced(opt)}
                    </button>
                  );
                })}
              </div>
              {r ? (
                <p className={`mt-3 text-sm ${r.ok ? "text-emerald-700" : "text-danger"}`}>
                  {r.ok ? t("correct") : t("wrong", { root: spaced(r.correct) })} ·{" "}
                  <Link href={verseHref(q.surah, q.ayah, q.wordIndex)} className="underline underline-offset-4">
                    {t("analyse")}
                  </Link>
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="mt-6 flex flex-wrap items-center gap-3" aria-live="polite">
        {result ? (
          <>
            <p className="font-display text-xl text-emerald-900" data-testid="quiz-score">
              {t("score", { score: formatNumber(locale, result.score), total: formatNumber(locale, result.total) })}
            </p>
            <p className="text-sm text-ink-soft">
              {result.saved ? t("saved") : result.signedIn ? t("saveFailed") : t("notSaved")}
            </p>
            <button
              type="button"
              className={buttonGhostClass}
              onClick={() => router.push({ pathname: "/learn", query: { surah, seed: Math.floor(Math.random() * 1e9) } })}
            >
              {t("again")}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={buttonClass} disabled={!complete || status === "checking"} onClick={submit}>
              {t("submit")}
            </button>
            {!complete ? <span className="text-sm text-ink-soft">{t("answerAll")}</span> : null}
            {status === "error" ? <span className="text-sm text-danger">{t("error")}</span> : null}
          </>
        )}
      </div>
    </div>
  );
}
