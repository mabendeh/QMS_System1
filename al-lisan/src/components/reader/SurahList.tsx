"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { countArgs, formatNumber } from "@/lib/format";
import { normalizeArabic } from "@/lib/quran/arabic";
import type { SurahMeta } from "@/lib/quran/types";
import { inputClass } from "../ui";

export function SurahList({ surahs }: { surahs: SurahMeta[] }) {
  const t = useTranslations("reader");
  const locale = useLocale();
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return surahs;
    const n = normalizeArabic(s);
    return surahs.filter(
      (x) =>
        String(x.number) === s ||
        x.transliteration.toLowerCase().includes(s) ||
        x.nameEn.toLowerCase().includes(s) ||
        (n && normalizeArabic(x.nameAr).includes(n)),
    );
  }, [q, surahs]);

  return (
    <>
      <label className="sr-only" htmlFor="surah-filter">{t("filter")}</label>
      <input id="surah-filter" className={`${inputClass} max-w-sm`} placeholder={t("filter")} value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((s) => (
          <li key={s.number}>
            <Link
              href={`/quran/${s.number}`}
              className="paper flex items-center gap-4 p-4 transition hover:border-gold-soft hover:shadow-sm"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-medium text-emerald-800">
                {formatNumber(locale, s.number)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{locale === "ar" ? `سورة ${s.nameAr}` : s.transliteration}</span>
                <span className="block text-xs text-ink-soft">
                  {locale === "ar" ? s.transliteration : s.nameEn} · {s.revelation === "meccan" ? t("meccan") : t("medinan")} ·{" "}
                  {t("verses", countArgs(locale, s.verses))}
                </span>
              </span>
              <span className="quran text-2xl text-emerald-900" lang="ar">{s.nameAr}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
