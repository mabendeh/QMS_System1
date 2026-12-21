"use client";
import { useTranslations } from "next-intl";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations();
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="font-display text-3xl text-emerald-900">{t("errors.genericTitle")}</h1>
      <p className="mt-3 text-ink-soft">{t("errors.genericBody")}</p>
      <button onClick={reset} className="mt-6 rounded-full bg-emerald-800 px-5 py-2 text-ivory">
        {t("common.tryAgain")}
      </button>
    </div>
  );
}
