"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { toArabicDigits } from "@/lib/quran/arabic";
import { KIND_LABEL, TAFSIR_COLLECTION_URL, TAFSIR_RELEASE, type TafsirSource } from "@/lib/tafsir/sources";

/** `text` undefined = not loaded yet (fetched when its tab is opened); null = this work has no comment on the verse. */
export type PanelText = { source: TafsirSource; text: string | null | undefined; filedUnder: number | null };

type Bi = { ar: string; en: string };
/** Shahrour's reading of the verse: verified passages of his books, or, failing those, the related concepts of his framework. */
export type ShahrourPanel = {
  passages: { id: string; work: Bi; edition: string | null; chapter: string | null; page: string; quotation: string | null; summary: string }[];
  concepts: { id: string; term: Bi; summary: Bi }[];
  noSource: Bi;
  status: Bi;
};

/** Quranic quotations inside a commentary (﴿…﴾) set in the Quran face, so text and comment stay distinct. */
function render(text: string): ReactNode[] {
  return text.split(/(﴿[^﴾]{1,600}﴾)/g).map((part, i) =>
    part.startsWith("﴿") ? (
      <span key={i} className="quran rounded bg-emerald-50 px-1 text-[1.15em] text-emerald-950" lang="ar">{part}</span>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export function TafsirPanel({ texts: initial, surah, ayah, shahrour }: { texts: PanelText[]; surah: number; ayah: number; shahrour?: ShahrourPanel }) {
  const t = useTranslations("tafsir");
  const locale = useLocale() as "ar" | "en";
  const [texts, setTexts] = useState(initial);
  const [loading, setLoading] = useState(false);
  const available = texts.filter((x) => x.text);
  /** Fetch the works not loaded yet (one, or all of them for the comparison). */
  async function load(ids: string[]) {
    const todo = texts.filter((x) => ids.includes(x.source.id) && x.text === undefined);
    if (!todo.length) return;
    setLoading(true);
    const got = await Promise.all(
      todo.map(async (x) => {
        try {
          const r = await fetch(`/api/tafsir?id=${x.source.id}&s=${surah}&a=${ayah}`);
          const d = (await r.json()) as { text: string | null; filedUnder: number | null };
          return { id: x.source.id, text: r.ok ? d.text : null, filedUnder: d.filedUnder ?? null };
        } catch {
          return { id: x.source.id, text: null, filedUnder: null };
        }
      }),
    );
    setTexts((cur) => cur.map((x) => { const g = got.find((y) => y.id === x.source.id); return g ? { ...x, text: g.text, filedUnder: g.filedUnder } : x; }));
    setLoading(false);
  }
  const [id, setId] = useState(available[0]?.source.id ?? (shahrour ? "shahrour" : texts[0]?.source.id));
  const [open, setOpen] = useState(false);
  const [compare, setCompare] = useState(false);
  /** Years and verse numbers: digits only, no thousands separator. */
  const num = (n: number) => (locale === "ar" ? toArabicDigits(n) : String(n));
  const long = (text: string) => text.length > 700;
  const current = texts.find((x) => x.source.id === id);

  if (!available.length && !shahrour && texts.every((x) => x.text !== undefined)) return <p className="text-sm text-ink-soft">{t("none")}</p>;

  const meta = (s: TafsirSource) => (
    <span className="text-xs text-ink-soft">
      {s.author[locale]} · {t("died", { ah: num(s.died.ah), ce: num(s.died.ce) })}
    </span>
  );

  return (
    <div data-testid="tafsir-panel" lang="ar">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("pick")}>
        {texts.map(({ source: s, text }) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={!compare && id === s.id}
            disabled={text === null}
            onClick={() => { setId(s.id); setCompare(false); setOpen(false); void load([s.id]); }}
            className={`rounded-full px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${!compare && id === s.id ? "bg-emerald-900 text-ivory shadow-sm" : "border border-line bg-paper text-emerald-900 hover:border-gold-soft"}`}
          >
            {s.author[locale]}
          </button>
        ))}
        {shahrour ? (
          <button
            type="button"
            role="tab"
            aria-selected={!compare && id === "shahrour"}
            data-testid="tab-shahrour"
            onClick={() => { setId("shahrour"); setCompare(false); }}
            className={`rounded-full px-3 py-1.5 text-sm transition-colors ${!compare && id === "shahrour" ? "bg-gold text-paper shadow-sm" : "border border-gold-soft bg-gold-50 text-ink hover:border-gold"}`}
          >
            {t("shahrourTab")}
          </button>
        ) : null}
        <button type="button" aria-pressed={compare} onClick={() => { if (!compare) void load(texts.map((x) => x.source.id)); setCompare((c) => !c); }} className={`ms-auto rounded-full px-3 py-1.5 text-xs ${compare ? "bg-gold-50 ring-1 ring-gold-soft" : "text-ink-soft hover:text-emerald-900"}`}>
          {t("compare")}
        </button>
      </div>

      {compare && loading ? <p className="mt-3 text-sm text-ink-soft" role="status">{t("loading")}</p> : null}
      {compare ? (
        <ul className="mt-4 grid gap-3 md:grid-cols-2" data-testid="tafsir-compare">
          {available.map(({ source: s, text, filedUnder }) => (
            <li key={s.id} className="rounded-2xl border border-line bg-paper p-4">
              <p className="flex flex-wrap items-baseline gap-2">
                <strong className="text-emerald-900">{s.title[locale]}</strong>
                <span className="rounded-full bg-parchment px-2 py-0.5 text-xs text-ink-soft">{KIND_LABEL[s.kind][locale]}</span>
              </p>
              {meta(s)}
              {filedUnder ? <p className="mt-1 text-xs text-ink-soft">{t("filedUnder", { a: num(filedUnder) })}</p> : null}
              <p className="mt-2 line-clamp-6 whitespace-pre-line text-sm leading-7">{render(text!)}</p>
              <button type="button" onClick={() => { setId(s.id); setCompare(false); setOpen(true); }} className="mt-2 text-sm text-emerald-700 underline underline-offset-4">{t("readAll")}</button>
            </li>
          ))}
        </ul>
      ) : id === "shahrour" && shahrour ? (
        <article className="mt-4 space-y-4 rounded-2xl border border-gold-soft bg-paper p-5" data-testid="shahrour-reading">
          <header>
            <h3 className="font-display text-xl text-emerald-900">{t("shahrourTitle")}</h3>
            <p className="text-xs text-ink-soft">{t("shahrourMeta")}</p>
          </header>
          {shahrour.passages.length ? (
            <ul className="space-y-3">
              {shahrour.passages.map((p) => (
                <li key={p.id} className="rounded-xl border border-line p-4">
                  {p.quotation ? <blockquote className="border-s-4 border-gold-soft ps-3 leading-8">«{p.quotation}»</blockquote> : null}
                  <p className="mt-2 leading-7">{p.summary}</p>
                  <p className="mt-2 text-xs text-ink-soft">
                    {p.work[locale]}{p.edition ? `، ${p.edition}` : ""}{p.chapter ? `، ${p.chapter}` : ""}، {t("page", { p: p.page })} · <span className="text-emerald-800">{t("verified")}</span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div role="note" className="rounded-xl border border-gold-soft bg-gold-50 px-4 py-3 text-sm leading-7" data-testid="no-verified-source">{shahrour.noSource[locale]}</div>
          )}
          {shahrour.concepts.length ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-emerald-900">{t("shahrourConcepts")}</p>
              {shahrour.concepts.map((c) => (
                <div key={c.id} className="rounded-xl border border-line p-4">
                  <p className="font-semibold text-emerald-900">{c.term[locale]}</p>
                  <p className="mt-1 text-sm leading-7">{c.summary[locale]}</p>
                  <Link href={{ pathname: "/library", query: { concept: c.id } }} className="mt-1 inline-block text-xs text-emerald-700 underline underline-offset-4">{t("toLibrary")}</Link>
                </div>
              ))}
              <p className="text-xs text-ink-soft">{shahrour.status[locale]}</p>
            </div>
          ) : !shahrour.passages.length ? (
            <p className="text-sm text-ink-soft">{t("shahrourNothing")}</p>
          ) : null}
        </article>
      ) : current && current.text === undefined ? (
        <p className="mt-4 rounded-2xl border border-line bg-paper p-5 text-sm text-ink-soft" role="status">{t("loading")}</p>
      ) : current && current.text === null ? (
        <p className="mt-4 rounded-2xl border border-line bg-paper p-5 text-sm text-ink-soft">{t("noneThis")}</p>
      ) : current?.text ? (
        <article className="mt-4 rounded-2xl border border-line bg-paper p-5" data-testid="tafsir-text">
          <header className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-display text-xl text-emerald-900">{current.source.title[locale]}</h3>
            <span className="rounded-full bg-parchment px-2 py-0.5 text-xs text-ink-soft">{KIND_LABEL[current.source.kind][locale]}</span>
          </header>
          {meta(current.source)}
          {current.filedUnder ? <p className="mt-2 rounded-lg bg-gold-50 px-3 py-1.5 text-xs">{t("filedUnder", { a: num(current.filedUnder) })}</p> : null}
          <div className={`relative mt-3 whitespace-pre-line leading-8 ${open || !long(current.text) ? "" : "max-h-72 overflow-hidden"}`}>
            {render(current.text)}
            {!open && long(current.text) ? <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-paper" /> : null}
          </div>
          {long(current.text) ? (
            <button type="button" onClick={() => setOpen((o) => !o)} className="mt-2 text-sm font-medium text-emerald-700 underline underline-offset-4">
              {open ? t("collapse") : t("readAll")}
            </button>
          ) : null}
        </article>
      ) : null}

      <p className="mt-3 text-xs leading-6 text-ink-soft" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
        {t("source", { release: TAFSIR_RELEASE, surah: num(surah), ayah: num(ayah) })}{" "}
        <a href={TAFSIR_COLLECTION_URL} className="underline underline-offset-4" rel="noopener noreferrer" target="_blank">Tafsir API</a>
      </p>
    </div>
  );
}
