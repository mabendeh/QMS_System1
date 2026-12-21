"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

type Mode = "flow" | "word-by-word";
const KEY = "allisan.reader";

/** Text size and reading mode, remembered in localStorage (profile sync for signed-in users is a TODO). */
export function ReaderControls({ children }: { children: ReactNode }) {
  const t = useTranslations("reader");
  const [scale, setScale] = useState(1);
  const [mode, setMode] = useState<Mode>("word-by-word");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once
      if (typeof saved.scale === "number") setScale(saved.scale);
      if (saved.mode === "flow" || saved.mode === "word-by-word") setMode(saved.mode);
    } catch {}
  }, []);

  const persist = (next: { scale?: number; mode?: Mode }) => {
    const s = next.scale ?? scale;
    const m = next.mode ?? mode;
    setScale(s);
    setMode(m);
    try {
      localStorage.setItem(KEY, JSON.stringify({ scale: s, mode: m }));
    } catch {}
  };

  return (
    <div data-mode={mode} style={{ ["--quran-scale" as string]: scale }}>
      <div className="paper mb-6 flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
        <span className="text-ink-soft">{t("fontSize")}</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="A-" className="size-8 rounded-full border border-line hover:bg-emerald-50"
            onClick={() => persist({ scale: Math.max(0.75, +(scale - 0.125).toFixed(3)) })}>
            −
          </button>
          <span className="w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
          <button type="button" aria-label="A+" className="size-8 rounded-full border border-line hover:bg-emerald-50"
            onClick={() => persist({ scale: Math.min(2, +(scale + 0.125).toFixed(3)) })}>
            +
          </button>
        </div>
        <span className="ms-4 text-ink-soft">{t("mode")}</span>
        <div className="flex rounded-full border border-line p-0.5" role="radiogroup" aria-label={t("mode")}>
          {(["word-by-word", "flow"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m}
              onClick={() => persist({ mode: m })}
              className={`rounded-full px-3 py-1 ${mode === m ? "bg-emerald-800 text-ivory" : "text-ink-soft"}`}>
              {m === "flow" ? t("modeFlow") : t("modeWords")}
            </button>
          ))}
        </div>
      </div>
      {children}
    </div>
  );
}
