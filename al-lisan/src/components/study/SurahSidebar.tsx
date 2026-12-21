"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { toArabicDigits } from "@/lib/quran/arabic";

type S = { number: number; nameAr: string; transliteration: string; verses: number };
const strip = (s: string) => s.replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآٱ]/g, "ا").toLowerCase();

/** The surah list beside the workspace: searchable, the current surah highlighted and scrolled into view. */
export function SurahSidebar({ surahs, current }: { surahs: S[]; current: number }) {
  const t = useTranslations("study");
  const locale = useLocale() as "ar" | "en";
  const [q, setQ] = useState("");
  const active = useRef<HTMLAnchorElement>(null);
  useEffect(() => active.current?.scrollIntoView({ block: "center" }), []);
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const shown = surahs.filter((s) => !q || strip(s.nameAr).includes(strip(q)) || strip(s.transliteration).includes(strip(q)) || String(s.number) === q.trim());
  return (
    <div className="flex h-full flex-col">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="rounded-full border border-line bg-paper px-3 py-2 text-sm focus:border-emerald-600" />
      <ul className="mt-3 max-h-[70vh] space-y-1 overflow-y-auto pe-1">
        {shown.map((s) => (
          <li key={s.number}>
            <Link
              ref={s.number === current ? active : undefined}
              href={{ pathname: "/study", query: { s: String(s.number) } }}
              aria-current={s.number === current ? "page" : undefined}
              className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors ${s.number === current ? "bg-emerald-900 text-ivory" : "hover:bg-emerald-50"}`}
            >
              <span className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs tabular-nums ${s.number === current ? "bg-emerald-800" : "bg-parchment"}`}>{n(s.number)}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{locale === "ar" ? s.nameAr : s.transliteration}</span>
              <span className={`text-xs tabular-nums ${s.number === current ? "text-emerald-100" : "text-ink-soft"}`}>{n(s.verses)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
