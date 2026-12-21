"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { toArabicDigits } from "@/lib/quran/arabic";
import { TYPE_LABEL, VERSE_TYPES, type VerseType } from "@/lib/quran/verse-type-meta";
import { MixBar } from "./MixBar";

export type PickerSurah = { number: number; nameAr: string; transliteration: string; revelation: "meccan" | "medinan"; verses: number; mix: Record<VerseType, number> };

const strip = (s: string) => s.replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآٱ]/g, "ا").toLowerCase();

export function SurahPicker({ surahs }: { surahs: PickerSurah[] }) {
  const t = useTranslations("study");
  const locale = useLocale() as "ar" | "en";
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<VerseType | "">("");
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const share = (s: PickerSurah, k: VerseType) => s.mix[k] / s.verses;
  let shown = surahs.filter((s) => !q || strip(s.nameAr).includes(strip(q)) || strip(s.transliteration).includes(strip(q)) || String(s.number) === q.trim());
  if (kind) shown = [...shown].sort((a, b) => share(b, kind) - share(a, kind)).slice(0, 30);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="w-64 rounded-full border border-line bg-paper px-4 py-2.5 text-sm focus:border-emerald-600" />
        <select value={kind} onChange={(e) => setKind(e.target.value as VerseType | "")} aria-label={t("sortBy")} className="rounded-full border border-line bg-paper px-4 py-2.5 text-sm">
          <option value="">{t("allOrder")}</option>
          {VERSE_TYPES.filter((k) => k !== "general").map((k) => <option key={k} value={k}>{t("mostOf", { kind: TYPE_LABEL[k][locale] })}</option>)}
        </select>
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="surah-picker">
        {shown.map((s) => (
          <li key={s.number}>
            <Link href={{ pathname: "/study", query: { s: String(s.number) } }} className="group block rounded-2xl border border-line bg-paper p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-600 hover:shadow-[0_14px_30px_-22px_rgba(8,38,28,0.7)]">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-sm font-semibold tabular-nums text-emerald-900 group-hover:bg-emerald-100">{n(s.number)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl text-emerald-950">{locale === "ar" ? s.nameAr : s.transliteration}</span>
                  <span className="block text-xs text-ink-soft">{t(`rev.${s.revelation}`)} · {t("verses", { n: n(s.verses) })}{kind ? ` · ${TYPE_LABEL[kind][locale]} ${Math.round(share(s, kind) * 100)}%` : ""}</span>
                </span>
              </div>
              <div className="mt-3"><MixBar mix={s.mix} locale={locale} height={6} /></div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
