"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { formatNumber, rootHref, verseHref } from "@/lib/format";

type Bi = { ar: string; en: string };
type Method = "bare" | "singular" | "lemma" | "root";
type Verdict = "consistent" | "mixed" | "none";

export type LabClaim = {
  id: string;
  claim: Bi;
  number: number;
  note?: Bi;
  verdict: Verdict;
  consistent: Method[];
  terms: { label: Bi; root: string; counts: Record<Method, number> }[];
  /** Dictionary entries (≥10 occurrences) whose total is exactly this number. */
  atNumber: number;
};
export type LabLetter = { surah: number; opening: string; letter: string; here: number; total: number; share: number; baseline: number; ratio: number };
export type LabData = {
  claims: LabClaim[];
  methods: { id: Method; label: Bi }[];
  base: { lemmas: number; equalPairs: number };
  letters: LabLetter[];
  unique: { roots: { root: string; key: string }[]; lemmas: number };
  surahNames: Bi[];
};

const TABS = ["claims", "letters", "unique", "method"] as const;
type Tab = (typeof TABS)[number];

const VERDICT_STYLE: Record<Verdict, string> = {
  consistent: "bg-emerald-100 text-emerald-950 ring-emerald-600/30",
  mixed: "bg-gold-50 text-[#5c4310] ring-gold-soft",
  none: "bg-[#f6e3e3] text-danger ring-danger/20",
};

const spaced = (r: string) => [...r].join(" ");

export function SecretsLab({ data }: { data: LabData }) {
  const t = useTranslations("secrets");
  const locale = useLocale() as "ar" | "en";
  const num = (n: number) => formatNumber(locale, n);
  const pct = (x: number) => new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : "en-US", { style: "percent", maximumFractionDigits: 1 }).format(x);
  const [tab, setTab] = useState<Tab>("claims");

  const held = data.claims.filter((c) => c.verdict === "consistent").length;

  return (
    <div className="mt-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat value={num(data.claims.length)} label={t("stats.checked")} />
        <Stat value={`${num(held)} / ${num(data.claims.length)}`} label={t("stats.held")} />
        <Stat value={num(data.base.equalPairs)} label={t("stats.pairs", { n: num(data.base.lemmas) })} tone="gold" />
      </div>

      <div role="tablist" aria-label={t("tabsLabel")} className="sticky top-0 z-10 -mx-4 mt-8 flex gap-1 overflow-x-auto border-b border-line bg-ivory/95 px-4 py-2 backdrop-blur">
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            data-testid={`tab-${k}`}
            onClick={() => setTab(k)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${tab === k ? "bg-emerald-800 text-paper shadow-sm" : "text-ink-soft hover:bg-emerald-50 hover:text-emerald-900"}`}
          >
            {t(`tabs.${k}`)}
          </button>
        ))}
      </div>

      <div className="mt-6" key={tab} style={{ animation: "lab-in 220ms ease-out" }}>
        {tab === "claims" && <Claims data={data} num={num} />}
        {tab === "letters" && <Letters data={data} num={num} pct={pct} />}
        {tab === "unique" && <Unique data={data} num={num} />}
        {tab === "method" && <MethodNote />}
      </div>
      <style>{`@keyframes lab-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[style*="lab-in"]{animation:none!important}.lab-bar{transition:none!important}}`}</style>
    </div>
  );
}

function Stat({ value, label, tone = "emerald" }: { value: string; label: string; tone?: "emerald" | "gold" }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-5">
      <div className={`font-display text-3xl tabular-nums ${tone === "gold" ? "text-gold" : "text-emerald-800"}`}>{value}</div>
      <div className="mt-1 text-sm text-ink-soft">{label}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- claims */

function Claims({ data, num }: { data: LabData; num: (n: number) => string }) {
  const t = useTranslations("secrets");
  const [filter, setFilter] = useState<Verdict | "all">("all");
  const shown = data.claims.filter((c) => filter === "all" || c.verdict === filter);
  return (
    <div>
      <p className="max-w-3xl text-ink-soft">{t("claims.lead")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(["all", "consistent", "mixed", "none"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${filter === f ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-line text-ink-soft hover:border-emerald-600"}`}
          >
            {f === "all" ? t("claims.all") : t(`verdict.${f}`)}{" "}
            <span className="tabular-nums opacity-70">{num(f === "all" ? data.claims.length : data.claims.filter((c) => c.verdict === f).length)}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {shown.map((c) => <ClaimCard key={c.id} c={c} methods={data.methods} num={num} />)}
      </div>
      <p className="mt-6 max-w-3xl rounded-2xl bg-gold-50 p-4 text-sm leading-7 text-ink">{t("claims.baseRate", { pairs: num(data.base.equalPairs), lemmas: num(data.base.lemmas) })}</p>
    </div>
  );
}

function ClaimCard({ c, methods, num }: { c: LabClaim; methods: LabData["methods"]; num: (n: number) => string }) {
  const t = useTranslations("secrets");
  const locale = useLocale() as "ar" | "en";
  const [method, setMethod] = useState<Method>(c.consistent[0] ?? "lemma");
  const max = Math.max(c.number, ...c.terms.map((x) => x.counts[method])) * 1.08;
  return (
    <article data-testid={`claim-${c.id}`} className="flex flex-col gap-4 rounded-3xl border border-line bg-paper p-5 shadow-[0_18px_40px_-34px_rgba(8,38,28,0.6)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold leading-8 text-ink">{c.claim[locale]}</h3>
        <span data-testid="verdict" className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${VERDICT_STYLE[c.verdict]}`}>{t(`verdict.${c.verdict}`)}</span>
      </div>

      <div role="radiogroup" aria-label={t("claims.rule")} className="flex flex-wrap gap-1 rounded-2xl bg-parchment/60 p-1">
        {methods.map((m) => {
          const ok = c.consistent.includes(m.id);
          return (
            <button
              key={m.id}
              role="radio"
              aria-checked={method === m.id}
              onClick={() => setMethod(m.id)}
              className={`flex-1 rounded-xl px-2 py-1.5 text-xs transition-all ${method === m.id ? "bg-paper font-semibold text-emerald-900 shadow-sm" : "text-ink-soft hover:text-emerald-900"}`}
            >
              {m.label[locale]}
              {ok && <span aria-hidden className="ms-1 text-emerald-700">●</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3">
        {c.terms.map((term) => {
          const v = term.counts[method];
          const hit = v === c.number;
          return (
            <div key={term.root + term.label.en}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span>
                  <span className="font-semibold" lang="ar">{term.label.ar}</span>
                  {locale === "en" && <span className="text-ink-soft"> · {term.label.en}</span>}{" "}
                  <Link href={rootHref(term.root)} className="ar-inline text-xs text-emerald-700 underline underline-offset-4" lang="ar">{spaced(term.root)}</Link>
                </span>
                <span className={`tabular-nums text-base font-bold ${hit ? "text-emerald-700" : "text-ink"}`}>{num(v)}{hit && " ✓"}</span>
              </div>
              <div className="relative mt-1.5 h-3 rounded-full bg-parchment">
                <div className={`lab-bar h-3 rounded-full transition-[width] duration-500 ease-out ${hit ? "bg-emerald-700" : "bg-gold"}`} style={{ width: `${(v / max) * 100}%` }} />
                <div className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ insetInlineStart: `${(c.number / max) * 100}%` }} title={t("claims.claimed", { n: num(c.number) })} />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-ink-soft">
          <span className="me-1 inline-block h-3 w-0.5 translate-y-0.5 bg-ink" />
          {t("claims.claimed", { n: num(c.number) })} · {t("claims.atNumber", { n: num(c.atNumber), number: num(c.number) })}
        </p>
      </div>

      {c.note && <p className="border-t border-line pt-3 text-sm leading-7 text-ink-soft">{c.note[locale]}</p>}
    </article>
  );
}

/* ---------------------------------------------------------------- disjointed letters */

function Letters({ data, num, pct }: { data: LabData; num: (n: number) => string; pct: (x: number) => string }) {
  const t = useTranslations("secrets");
  const locale = useLocale() as "ar" | "en";
  const surahs = useMemo(() => [...new Set(data.letters.map((l) => l.surah))], [data.letters]);
  const [surah, setSurah] = useState<number>(50);
  const rows = data.letters.filter((l) => l.surah === surah);
  const above = data.letters.filter((l) => l.ratio > 1).length;
  const top = Math.max(...rows.flatMap((r) => [r.share, r.baseline])) * 1.1;
  const name = (s: number) => data.surahNames[s - 1][locale];
  return (
    <div>
      <p className="max-w-3xl text-ink-soft">{t("letters.lead")}</p>
      <p className="mt-3 max-w-3xl font-medium text-ink">{t("letters.summary", { above: num(above), cases: num(data.letters.length), surahs: num(surahs.length) })}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        {surahs.map((s) => {
          const opening = data.letters.find((l) => l.surah === s)!.opening;
          return (
            <button
              key={s}
              onClick={() => setSurah(s)}
              aria-pressed={surah === s}
              className={`rounded-2xl border px-3 py-2 text-start transition-all ${surah === s ? "border-emerald-700 bg-emerald-800 text-paper shadow" : "border-line bg-paper hover:-translate-y-0.5 hover:border-emerald-600"}`}
            >
              <span className="quran block text-xl leading-8" lang="ar">{opening}</span>
              <span className={`block text-xs ${surah === s ? "text-emerald-100" : "text-ink-soft"}`}>{num(s)} · {name(s)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 rounded-3xl border border-line bg-paper p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl text-emerald-950">{name(surah)}</h3>
          <Link href={verseHref(surah, 1)} className="text-sm text-emerald-700 underline underline-offset-4">{t("letters.open")}</Link>
        </div>
        <div className="mt-4 flex flex-col gap-5">
          {rows.map((r) => (
            <div key={r.letter}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="quran text-3xl leading-10" lang="ar">{r.letter}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${r.ratio > 1 ? "bg-emerald-100 text-emerald-950" : "bg-parchment text-ink-soft"}`}>
                  {t("letters.ratio", { r: formatNumber(locale, Math.round(r.ratio * 100) / 100) })}
                </span>
              </div>
              <Bar label={t("letters.here", { n: num(r.here), total: num(r.total) })} value={r.share} max={top} text={pct(r.share)} tone="emerald" />
              <Bar label={t("letters.quran")} value={r.baseline} max={top} text={pct(r.baseline)} tone="muted" />
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 max-w-3xl text-sm leading-7 text-ink-soft">{t("letters.caveat")}</p>
    </div>
  );
}

function Bar({ label, value, max, text, tone }: { label: string; value: number; max: number; text: string; tone: "emerald" | "muted" }) {
  return (
    <div className="mt-1.5 grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs text-ink-soft">
      <span className="truncate">{label}</span>
      <div className="h-2.5 rounded-full bg-parchment">
        <div className={`lab-bar h-2.5 rounded-full transition-[width] duration-500 ease-out ${tone === "emerald" ? "bg-emerald-700" : "bg-gold-soft"}`} style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <span className="tabular-nums">{text}</span>
    </div>
  );
}

/* ---------------------------------------------------------------- unique words */

function Unique({ data, num }: { data: LabData; num: (n: number) => string }) {
  const t = useTranslations("secrets");
  const locale = useLocale() as "ar" | "en";
  const [q, setQ] = useState("");
  const [surahFilter, setSurahFilter] = useState(0);
  const norm = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/\s/g, "");
  const shown = data.unique.roots.filter((r) => (!q || norm(r.root).includes(norm(q))) && (!surahFilter || r.key.startsWith(`${surahFilter}:`)));
  const surahs = [...new Set(data.unique.roots.map((r) => Number(r.key.split(":")[0])))];
  return (
    <div>
      <p className="max-w-3xl text-ink-soft">{t("unique.lead", { roots: num(data.unique.roots.length), lemmas: num(data.unique.lemmas) })}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("unique.search")}
          aria-label={t("unique.search")}
          className="w-56 rounded-full border border-line bg-paper px-4 py-2 text-sm focus:border-emerald-600"
          lang="ar"
          dir="rtl"
        />
        <select value={surahFilter} onChange={(e) => setSurahFilter(Number(e.target.value))} aria-label={t("unique.surah")} className="rounded-full border border-line bg-paper px-4 py-2 text-sm">
          <option value={0}>{t("unique.allSurahs")}</option>
          {surahs.map((s) => <option key={s} value={s}>{num(s)} · {data.surahNames[s - 1][locale]}</option>)}
        </select>
        <span className="self-center text-sm tabular-nums text-ink-soft">{t("unique.shown", { n: num(shown.length) })}</span>
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((r) => {
          const [s, a] = r.key.split(":").map(Number);
          return (
            <li key={r.root} className="group rounded-2xl border border-line bg-paper p-3 transition-all hover:-translate-y-0.5 hover:border-emerald-600 hover:shadow">
              <Link href={rootHref(r.root)} className="ar-inline block text-center font-display text-2xl text-emerald-900" lang="ar">{spaced(r.root)}</Link>
              <Link href={verseHref(s, a)} className="mt-1 block text-center text-xs text-ink-soft group-hover:text-emerald-700">
                {data.surahNames[s - 1][locale]} {num(a)}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- method */

function MethodNote() {
  const t = useTranslations("secrets");
  return (
    <div className="grid max-w-4xl gap-4 md:grid-cols-2">
      {(["rules", "same", "base", "limits"] as const).map((k) => (
        <section key={k} className="rounded-3xl border border-line bg-paper p-5">
          <h3 className="font-semibold text-emerald-900">{t(`method.${k}.title`)}</h3>
          <p className="mt-2 text-sm leading-7 text-ink-soft">{t(`method.${k}.body`)}</p>
        </section>
      ))}
    </div>
  );
}
