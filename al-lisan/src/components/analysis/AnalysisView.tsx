"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { highlights } from "@/lib/analysis/highlights";
import { Link } from "@/i18n/navigation";
import type { AnalysisParams, Facts, Report, StoredReport } from "@/lib/analysis/report";
import { formatNumber, rootHref, verseHref } from "@/lib/format";
import { CONCEPTS, LIMIT_EXAMPLES, NO_VERIFIED_SOURCE, SUMMARY_STATUS } from "@/lib/shahrour/library";
import { buttonClass, buttonGhostClass, Notice } from "../ui";
import { ConceptMap } from "./ConceptMap";

type Props = { params: AnalysisParams; facts: Facts; initial: StoredReport | null; canGenerate: boolean; aiConfigured: boolean; tafsir?: ReactNode };

/** The ten modes, grouped into five tabs so a reader meets one question at a time. */
const GROUPS = {
  summary: ["M10"],
  tafsir: ["M6"],
  language: ["M1", "M2", "M3"],
  quran: ["M4", "M8"],
  method: ["M5", "M7", "M6"],
  reflect: ["M9"],
} as const;
type Group = keyof typeof GROUPS;
const groupOf = (mode: string) => (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as readonly string[]).includes(mode)) ?? "summary";
/** Item id ("W.3", "M2.1", "M8.4"…) → its mode. */
const modeOfItem = (id: string) => (id.startsWith("W.") ? "M1" : id.split(".")[0]);
const spaced = (root: string) => [...root].join(" ");
const Chip = ({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "green" | "gold" | "red" | "id" }) => (
  <span
    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${
      { plain: "bg-paper ring-1 ring-line", green: "bg-emerald-100 text-emerald-900", gold: "bg-gold-50 ring-1 ring-gold-soft", red: "bg-paper text-danger ring-1 ring-danger/30", id: "rounded bg-parchment text-ink-soft" }[tone]
    }`}
  >
    {children}
  </span>
);

function Mode({ id, n, title, tag, open, children }: { id: string; n: number; title: string; tag: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="paper group scroll-mt-24" open={open} data-layer={n} id={`mode-${id}`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-5 sm:p-6">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-900 text-sm text-ivory">{n}</span>
        <h2 className="font-display text-xl text-emerald-900">{title}</h2>
        <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-ink-soft">{tag}</span>
        <span aria-hidden className="ms-auto text-ink-soft transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-5 border-t border-line px-5 pb-6 pt-5 sm:px-6">{children}</div>
    </details>
  );
}

const Sub = ({ children }: { children: ReactNode }) => <h3 className="text-sm font-medium text-ink-soft">{children}</h3>;

/** The analysis of a verse, passage or surah in ten modes: computed evidence always, commentary once generated. */
export function AnalysisView({ params, facts, initial, canGenerate, aiConfigured, tafsir }: Props) {
  const t = useTranslations("analysis");
  const tt = useTranslations("tafsir");
  const locale = useLocale() as "ar" | "en";
  const [stored, setStored] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r: Report | undefined = stored?.report;
  const num = (x: number) => formatNumber(locale, x);
  const range = facts.kind === "verse" ? `${params.surah}:${params.from}` : `${params.surah}:${params.from}-${params.to}`;
  const concepts = CONCEPTS.filter((c) => facts.concepts.includes(c.id));
  const hl = highlights(facts);
  const [group, setGroup] = useState<Group>("summary");
  const [all, setAll] = useState(false);
  /** Without the AI layer, modes that would hold only model commentary are left out rather than shown empty. */
  const aiOnly = new Set(["M6", "M8", "M9", "M10"]);
  const show = (mode: string) =>
    (all || groupOf(mode) === group) && (aiConfigured || !!r || !(aiOnly.has(mode) || (mode === "M7" && !facts.limitExample)));
  const showGroup = (g: Group) => all || group === g;
  const pending = aiConfigured ? <p className="text-sm text-ink-soft">{t("notGenerated")}</p> : null;

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/analysis", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.report) setStored(data.report);
      else if (data.error === "quota_exceeded") setError(t("errors.quota"));
      else if (data.error === "unauthorized") setError(t("errors.signIn"));
      else if (data.error === "ai_not_configured" || data.error === "usage_metering_not_configured") setError(t("notConfigured"));
      else setError(t("errors.generic"));
    } catch {
      setError(t("errors.generic"));
    }
    setBusy(false);
  }

  /** Go to an item or a mode, switching tab first when it lives in another one. */
  const openMode = (id: string) => {
    const mode = id.startsWith("mode-") ? id.slice(5) : modeOfItem(id);
    if (!all) setGroup(groupOf(mode));
    setTimeout(() => {
      const el = document.getElementById(id);
      const d = el?.closest("details");
      if (d) d.open = true;
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  };
  function print() {
    setAll(true);
    setTimeout(() => {
      document.querySelectorAll<HTMLDetailsElement>("details[data-layer]").forEach((d) => (d.open = true));
      window.print();
    }, 50);
  }

  const exportQuery = new URLSearchParams({
    surah: String(params.surah), from: String(params.from), to: String(params.to), window: String(params.window),
    depth: params.depth, lenses: params.lenses ? "1" : "0", strict: params.strict ? "1" : "0", locale: params.locale,
  });

  const evidence = (ev: { id: string; ok: boolean }[]) => (
    <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs" dir="ltr">
      {ev.length ? (
        ev.map((e) => (
          <span key={e.id} className={`rounded-full px-2 py-0.5 ${e.ok ? "bg-emerald-50 text-emerald-800" : "bg-paper text-danger line-through ring-1 ring-danger/30"}`}>{e.id}</span>
        ))
      ) : (
        <span className="rounded-full bg-gold-50 px-2 py-0.5 text-ink" dir={locale === "ar" ? "rtl" : "ltr"}>{t("noEvidence")}</span>
      )}
    </p>
  );
  const items = (rows: { id: string; label?: string; text: string; evidence: { id: string; ok: boolean }[] }[], badge?: (i: number) => ReactNode) => (
    <ul className="space-y-3">
      {rows.map((i, k) => (
        <li key={i.id} id={i.id} className="scroll-mt-24 rounded-xl border border-line/70 p-3">
          <p className="leading-relaxed">
            <span className="me-2"><Chip tone="id">{i.id}</Chip></span>
            {badge ? <span className="me-2">{badge(k)}</span> : null}
            {i.label ? <strong className="me-1 text-emerald-900">{i.label}:</strong> : null}
            <span className="whitespace-pre-line">{i.text}</span>
          </p>
          {evidence(i.evidence)}
        </li>
      ))}
    </ul>
  );
  const commentary = (children: ReactNode) => (!r && !aiConfigured ? null :
    <div className="space-y-3">
      <Sub>{t("commentary")}</Sub>
      {r ? children : pending}
    </div>
  );
  const from = (ids: string[]) =>
    ids.length ? (
      <span className="ms-2 inline-flex flex-wrap gap-1 text-xs" dir="ltr">
        {ids.map((id) => (
          <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); openMode(id); }} className="rounded bg-parchment px-1.5 py-0.5 text-emerald-800 underline-offset-2 hover:underline">{id}</a>
        ))}
      </span>
    ) : (
      <span className="ms-2"><Chip tone="gold">{t("untraced")}</Chip></span>
    );
  const verseLine = (v: { key: string; ayah: number; text: string }, big = false) => (
    <p key={v.key} className={`quran ${big ? "text-2xl" : "text-lg text-ink-soft"}`} lang="ar">
      {v.text} <Link href={verseHref(params.surah, v.ayah)} className="text-xs text-emerald-800" dir="ltr">({v.key})</Link>
    </p>
  );
  const removedTotal = r ? Object.values(r.removed).reduce((a, b) => a + b, 0) : 0;
  const tartilKeys = new Set(r?.M4.map((x) => x.ref) ?? []);

  return (
    <div className="space-y-4" data-testid="analysis-report">
      {/* Generate / status / export */}
      <div className="paper space-y-3 p-5 sm:p-6 print:hidden">
        {r ? (
          <Notice tone="warn">{stored?.verification === "reviewed" ? t("reviewed") : t("disclaimer")}</Notice>
        ) : !aiConfigured ? (
          <Notice>
            {tt("aiOff")}{" "}
            {tafsir ? <button type="button" onClick={() => { setAll(false); setGroup("tafsir"); }} className="font-medium text-emerald-700 underline underline-offset-4">{tt("toTafsir")}</button> : null}
          </Notice>
        ) : !canGenerate ? (
          <Notice>
            {t("errors.signIn")}{" "}
            <Link href="/auth/login" className="font-medium text-emerald-700 underline underline-offset-4">{t("signIn")}</Link>
          </Notice>
        ) : (
          <>
            <p className="text-sm text-ink-soft">{t("generateLead")}</p>
            <button type="button" onClick={generate} disabled={busy} className={buttonClass}>{busy ? t("generating") : t("generate")}</button>
            {busy ? <p role="status" className="text-sm text-ink-soft">{t("wait")}</p> : null}
          </>
        )}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        {r && removedTotal ? (
          <p className="text-xs text-ink-soft" data-testid="removed">
            {t("removed", { n: num(removedTotal) })}{" "}
            <span dir="ltr">({Object.entries(r.removed).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ")})</span>
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <a href={`/api/analysis/export?${exportQuery}&format=json`} className={buttonGhostClass}>JSON</a>
          <a href={`/api/analysis/export?${exportQuery}&format=md`} className={buttonGhostClass}>Markdown</a>
          <button type="button" onClick={print} className={buttonGhostClass}>{t("print")}</button>
        </div>
      </div>

      {/* A. The text */}
      <section className="paper space-y-3 p-5 sm:p-6" data-testid="verse-block">
        <h2 className="font-display text-xl text-emerald-900">
          {locale === "ar" ? `سورة ${facts.surah.nameAr}` : facts.surah.transliteration} <span dir="ltr">{range}</span>
        </h2>
        <p className="text-sm text-ink-soft">{t(`revelation.${facts.surah.revelation}`)} · {t("verseCount", { n: num(facts.surah.verses) })}</p>
        {facts.before.map((v) => verseLine(v))}
        <div className="rounded-xl bg-emerald-50 p-3">
          {facts.verses.slice(0, 60).map((v) => verseLine(v, true))}
          {facts.verses.length > 60 ? <p className="mt-2 text-sm text-ink-soft">{t("moreVerses", { n: num(facts.verses.length - 60) })}</p> : null}
        </div>
        {facts.after.map((v) => verseLine(v))}
        <p className="text-xs text-ink-soft">{t("noTranslation")}</p>
        {facts.refrains.length ? (
          <p className="text-sm">{t("refrains")} {facts.refrains.map((x) => <span key={x.key} className="me-2" dir="ltr">{x.key} ×{x.count}</span>)}</p>
        ) : null}
      </section>

      <nav aria-label={t("modesNav")} className="sticky top-16 z-20 -mx-1 flex items-center gap-1.5 overflow-x-auto bg-ivory/95 px-1 py-2 backdrop-blur print:hidden" role="tablist">
        {(Object.keys(GROUPS) as Group[]).filter((g) => g !== "tafsir" || tafsir).map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={!all && group === g}
            data-testid={`group-${g}`}
            onClick={() => { setAll(false); setGroup(g); }}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm transition-colors ${!all && group === g ? "bg-emerald-900 text-ivory shadow-sm" : "border border-line bg-paper text-emerald-900 hover:border-gold-soft"}`}
          >
            {t(`groups.${g}`)}
            <span className="ms-1.5 text-xs opacity-70">{GROUPS[g].map((m) => num(Number(m.slice(1)))).join("·")}</span>
          </button>
        ))}
        <button type="button" aria-pressed={all} onClick={() => setAll((x) => !x)} className={`ms-auto shrink-0 rounded-full px-3 py-1.5 text-xs ${all ? "bg-gold-50 ring-1 ring-gold-soft" : "text-ink-soft hover:text-emerald-900"}`}>
          {t("showAll")}
        </button>
      </nav>

      {showGroup("summary") ? (
        <section className="paper space-y-5 p-5 sm:p-6" data-testid="gist">
          <h2 className="font-display text-2xl text-emerald-900">{t("gistTitle")}</h2>
          {r?.S && (r.S.gist || r.S.points.length) ? (
            <div className="space-y-3">
              {r.S.gist ? <p className="text-lg leading-relaxed">{r.S.gist}</p> : null}
              {r.S.points.length ? (
                <ol className="space-y-2">
                  {r.S.points.map((m, i) => (
                    <li key={i} className="flex gap-3 leading-relaxed">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs text-emerald-900">{num(i + 1)}</span>
                      <span>{m.text}{from(m.from)}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          ) : (
            aiConfigured || r ? <p className="text-sm text-ink-soft">{r ? t("gistMissing") : t("gistPending")}</p> : null
          )}

          <div className="rounded-2xl bg-emerald-50 p-4" data-testid="highlights">
            <h3 className="text-sm font-semibold text-emerald-900">{t("hl.title")}</h3>
            <ul className="mt-3 grid gap-3 text-sm leading-relaxed sm:grid-cols-2">
              {hl.rare.length ? (
                <li>
                  <span className="block text-xs text-ink-soft">{t("hl.rare")}</span>
                  {hl.rare.map((x) => (
                    <Link key={x.root} href={rootHref(x.root)} className="me-3 inline-flex items-baseline gap-1">
                      <span className="ar-inline font-semibold text-emerald-800" lang="ar">{spaced(x.root)}</span>
                      <span className="text-xs text-ink-soft">{x.onlyHere ? t("hl.onlyHere") : t("hl.times", { n: num(x.inQuran) })}</span>
                    </Link>
                  ))}
                </li>
              ) : null}
              {hl.strongest ? (
                <li>
                  <span className="block text-xs text-ink-soft">{t("hl.strongest", { n: num(hl.linked) })}</span>
                  <a href={`#mode-M4`} onClick={(e) => { e.preventDefault(); openMode("mode-M4"); }} className="font-semibold text-emerald-800 underline underline-offset-4" dir="ltr">{hl.strongest.key}</a>{" "}
                  <span className="text-xs text-ink-soft">{t("hl.sharing")} <span className="ar-inline" lang="ar">{hl.strongest.shared.map(spaced).join("، ")}</span></span>
                </li>
              ) : null}
              {hl.pairs.length ? (
                <li>
                  <span className="block text-xs text-ink-soft">{t("hl.pairs")}</span>
                  {hl.pairs.map((p) => (
                    <a key={p.id} href="#mode-M3" onClick={(e) => { e.preventDefault(); openMode("mode-M3"); }} className="me-3 inline-block">
                      <span className="ar-inline font-semibold text-emerald-800" lang="ar">{p.a} / {p.b}</span> <span className="text-xs text-ink-soft">{t("hl.together", { n: num(p.together) })}</span>
                    </a>
                  ))}
                </li>
              ) : null}
              <li>
                <span className="block text-xs text-ink-soft">{t("hl.method")}</span>
                {hl.concepts ? t("hl.concepts", { n: num(hl.concepts) }) : t("hl.noConcepts")}
                {hl.limit ? <> · <a href="#mode-M7" onClick={(e) => { e.preventDefault(); openMode("mode-M7"); }} className="text-emerald-800 underline underline-offset-4">{t("hl.limit", { type: LIMIT_EXAMPLES.find((e) => e.type === hl.limit)!.label[locale] })}</a></> : null}
              </li>
            </ul>
            <p className="mt-3 text-xs text-ink-soft">{t("hl.note")}</p>
          </div>
        </section>
      ) : null}

      {/* 1. Linguistic analysis */}
      {showGroup("tafsir") && tafsir ? (
        <section className="paper space-y-4 p-5 sm:p-6" data-testid="analysis-tafsir">
          <h2 className="font-display text-2xl text-emerald-900">{tt("heading")}</h2>
          <p className="text-sm text-ink-soft">{tt("lead")}</p>
          {tafsir}
        </section>
      ) : null}

      {show("M1") ? (
      <Mode id="M1" n={1} title={t("modes.M1")} tag={t("tags.text")} open>
        {facts.detail ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-start text-sm" data-testid="word-table">
              <thead className="text-xs text-ink-soft">
                <tr>
                  {(["word", "root", "morphology", "grammar", "meaning"] as const).map((c) => (
                    <th key={c} className="p-1.5 text-start font-normal">{t(`cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {facts.words.map((w) => {
                  const c = r?.M1.words.find((x) => x.ref === w.key && x.position === w.position);
                  return (
                    <tr key={`${w.key}:${w.position}`} id={c?.id} className="border-t border-line/60 align-top">
                      <td className="p-1.5">
                        <Link href={verseHref(params.surah, Number(w.key.split(":")[1]), w.position)} className="quran text-xl hover:text-emerald-700" lang="ar">{w.text}</Link>
                      </td>
                      <td className="p-1.5">
                        {w.root ? (
                          <Link href={rootHref(w.root)} className="ar-inline text-emerald-800 underline-offset-4 hover:underline" lang="ar">{spaced(w.root)}</Link>
                        ) : "—"}
                        {w.inQuran ? <span className="block text-xs text-ink-soft">{t("inQuran", { n: num(w.inQuran) })}</span> : null}
                      </td>
                      <td className="p-1.5 text-xs leading-relaxed">{w.morphology[locale]}{w.pattern ? <span className="block text-ink-soft" dir="ltr">{w.pattern}</span> : null}</td>
                      <td className="p-1.5 text-xs leading-relaxed">{c?.role || "—"}</td>
                      <td className="p-1.5 text-xs leading-relaxed">{c ? <>{c.meaning} <Chip tone="id">{c.id}</Chip></> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t("largeRange")}</p>
        )}
        <p className="text-xs text-ink-soft">{t("wordSources")}</p>
        {facts.particles.length ? (
          <div>
            <Sub>{t("particlesHeading")}</Sub>
            <ul className="mt-2 flex flex-wrap gap-2">
              {facts.particles.map((p) => (
                <li key={`${p.form}|${p.label.en}`} className="inline-flex items-baseline gap-2 rounded-full border border-line bg-ivory px-3 py-1 text-sm">
                  <span className="quran text-lg leading-normal" lang="ar">{p.form}</span>
                  <span className="text-xs text-ink-soft">{p.label[locale]} ×{num(p.count)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {commentary(r ? items(r.M1.notes) : null)}
      </Mode>
      ) : null}

      {/* 2. Word analysis */}
      {show("M2") ? (
      <Mode id="M2" n={2} title={t("modes.M2")} tag={t("tags.text")} open>
        <div>
          <Sub>{t("rootsHeading")}</Sub>
          <ul className="mt-2 flex flex-wrap gap-2">
            {facts.roots.map((x) => (
              <li key={x.root}>
                <Link href={rootHref(x.root)} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ivory px-3 py-1 text-sm hover:border-gold-soft">
                  <span className="ar-inline" lang="ar">{spaced(x.root)}</span>
                  <span className="text-xs text-ink-soft tabular-nums">{num(x.inScope)} / {num(x.inQuran)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {commentary(r ? items(r.M2) : null)}
      </Mode>
      ) : null}

      {/* 3. Non-synonymy */}
      {show("M3") ? (
      <Mode id="M3" n={3} title={t("modes.M3")} tag={t("tags.text")} open>
        <p className="text-sm text-ink-soft">{t("pairsNote")}</p>
        {facts.pairs.length ? (
          <ul className="space-y-3" data-testid="pairs">
            {facts.pairs.map((p) => {
              const v = r?.M3.find((x) => x.pair === p.id);
              return (
                <li key={p.id} id={v?.id} className="scroll-mt-24 rounded-xl border border-line/70 p-3">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <strong className="ar-inline text-lg text-emerald-900" lang="ar">{p.a.label}</strong>
                    <span className="text-xs text-ink-soft">{t("occ", { n: num(p.a.count), v: num(p.a.verses) })}</span>
                    <span aria-hidden>⟷</span>
                    <strong className="ar-inline text-lg text-emerald-900" lang="ar">{p.b.label}</strong>
                    <span className="text-xs text-ink-soft">{t("occ", { n: num(p.b.count), v: num(p.b.verses) })}</span>
                  </p>
                  <p className="mt-1 text-sm">{t("together", { n: num(p.together) })} · <Link href={{ pathname: "/compare", query: { pair: p.id } }} className="text-emerald-700 underline underline-offset-4">{t("openCompare")}</Link></p>
                  {v ? (
                    <div className="mt-2">
                      <p className="leading-relaxed">
                        <span className="me-2"><Chip tone="id">{v.id}</Chip></span>
                        <span className="me-2"><Chip tone={v.verdict === "established" ? "green" : v.verdict === "plausible" ? "gold" : v.verdict === "not_established" ? "plain" : "red"}>{t(`verdicts.${v.verdict}`)}</Chip></span>
                        {v.text}
                      </p>
                      {evidence(v.evidence)}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t("noPairs")}</p>
        )}
        {!r ? pending : null}
      </Mode>
      ) : null}

      {/* 4. Thematic tartil */}
      {show("M4") ? (
      <Mode id="M4" n={4} title={t("modes.M4")} tag={t("tags.text")} open>
        <p className="text-sm text-ink-soft">{t("tartilNote")}</p>
        {facts.terms.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-ink-soft">
                <tr>
                  <th className="p-1.5 text-start font-normal">{t("cols.root")}</th>
                  <th className="p-1.5 text-start font-normal">{t("cols.verses")}</th>
                  <th className="p-1.5 text-start font-normal">{t("cols.meccanMedinan")}</th>
                </tr>
              </thead>
              <tbody>
                {facts.terms.map((x) => (
                  <tr key={x.root} className="border-t border-line/60">
                    <td className="p-1.5"><Link href={rootHref(x.root)} className="ar-inline text-emerald-800 underline-offset-4 hover:underline" lang="ar">{spaced(x.root)}</Link></td>
                    <td className="p-1.5 tabular-nums">{num(x.verses)}</td>
                    <td className="p-1.5 tabular-nums">{num(x.meccan)} / {num(x.medinan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <ConceptMap facts={facts} label={range} highlighted={tartilKeys} />
        {facts.crossRefs.length ? (
          <ul className="space-y-3" data-testid="cross-refs">
            {facts.crossRefs.map((c) => {
              const x = r?.M4.find((y) => y.ref === c.key);
              return (
                <li key={c.key} id={x?.id} className={`scroll-mt-24 rounded-xl border p-3 ${x ? "border-gold-soft" : "border-line/70"}`}>
                  <Link href={verseHref(c.surah, c.ayah, c.positions[x?.shared ?? c.sharedRoots[0]])} className="text-sm text-emerald-700 underline underline-offset-4" dir="ltr">{c.key}</Link>
                  <p className="quran text-lg" lang="ar">{c.text}</p>
                  <p className="text-xs text-ink-soft">
                    {t("sharedRoots")}:{" "}
                    {c.sharedRoots.map((s) => (
                      <Link key={s} href={verseHref(c.surah, c.ayah, c.positions[s])} className="ar-inline me-2 underline-offset-4 hover:underline" lang="ar">{spaced(s)}</Link>
                    ))}
                  </p>
                  {x ? (
                    <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
                      <dt className="text-ink-soft"><Chip tone="id">{x.id}</Chip></dt>
                      <dd><Chip tone="green">{t(`relations.${x.relation}`)}</Chip> {x.concept}</dd>
                      {x.similarities ? <><dt className="text-ink-soft">{t("similarities")}</dt><dd>{x.similarities}</dd></> : null}
                      {x.differences ? <><dt className="text-ink-soft">{t("differences")}</dt><dd>{x.differences}</dd></> : null}
                      <dt className="text-ink-soft">{t("contribution")}</dt>
                      <dd>{x.contribution}</dd>
                    </dl>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t("noCross")}</p>
        )}
        {!r ? pending : null}
      </Mode>
      ) : null}

      {/* 5. Shahrour */}
      {show("M5") ? (
      <Mode id="M5" n={5} title={t("modes.M5")} tag={t("tags.framework")} open>
        {facts.verifiedPassages ? (
          <Notice>{t("passagesFound", { n: num(facts.verifiedPassages) })}</Notice>
        ) : (
          <div role="note" className="rounded-xl border border-gold-soft bg-gold-50 px-4 py-3 text-sm" data-testid="no-verified-source">
            {NO_VERIFIED_SOURCE[locale]}
          </div>
        )}
        {concepts.length ? (
          <div className="space-y-3">
            <Sub>{t("conceptsHeading")}</Sub>
            {concepts.map((c) => (
              <article key={c.id} className="rounded-xl border border-line/70 p-3" data-concept={c.id}>
                <h4 className="font-display text-lg text-emerald-900">{c.term[locale]}</h4>
                <p className="mt-1 text-xs text-ink-soft">{SUMMARY_STATUS[locale]}</p>
                <dl className="mt-2 space-y-2 text-sm leading-relaxed">
                  <div><dt className="font-medium text-emerald-900">{t("framework.his")}</dt><dd>{c.shahrour[locale]}</dd></div>
                  <div><dt className="font-medium text-emerald-900">{t("framework.mainstream")}</dt><dd>{c.mainstream[locale]}</dd></div>
                  <div><dt className="font-medium text-emerald-900">{t("framework.critique")}</dt><dd>{c.critique[locale]}</dd></div>
                  <div><dt className="font-medium text-emerald-900">{t("framework.open")}</dt><dd>{c.open[locale]}</dd></div>
                </dl>
                {c.verses.length ? (
                  <p className="mt-2 flex flex-wrap gap-2 text-xs" dir="ltr">
                    {c.verses.map((v) => {
                      const [s, a] = v.split(":").map(Number);
                      return <Link key={v} href={{ pathname: "/analysis", query: { surah: String(s), from: String(a) } }} className="rounded-full bg-paper px-2 py-0.5 text-emerald-800 ring-1 ring-line">{v}</Link>;
                    })}
                  </p>
                ) : null}
                <Link href={{ pathname: "/library", query: { concept: c.id } }} className="mt-2 inline-block text-xs text-emerald-700 underline underline-offset-4">{t("toLibrary")}</Link>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t("noConcepts")}</p>
        )}
        {commentary(r ? items(r.M5, (k) => <Chip tone="green">{t(`principles.${r.M5[k].principle}`)}</Chip>) : null)}
      </Mode>
      ) : null}

      {/* 6. Comparison */}
      {show("M6") ? (
      <Mode id="M6" n={6} title={t("modes.M6")} tag={t("tags.summary")} open>
        <p className="text-sm text-ink-soft">{t("schoolsNote")}</p>
        {!r ? (
          pending
        ) : !r.M6.disagreement ? (
          <p>{t("noDisagreement")}</p>
        ) : (
          <>
            {r.M6.crux ? <p className="leading-relaxed"><strong className="text-emerald-900">{t("crux")}:</strong> {r.M6.crux}</p> : null}
            <ul className="space-y-2">
              {r.M6.positions.map((p, i) => (
                <li key={i} className="rounded-xl border border-line/70 p-3">
                  <strong className="text-emerald-900">{t(`schools.${p.school}`)}:</strong> <span className="whitespace-pre-line">{p.text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Mode>
      ) : null}

      {/* 7. Theory of limits */}
      {show("M7") ? (
      <Mode id="M7" n={7} title={t("modes.M7")} tag={t("tags.framework")} open>
        <p className="text-sm text-ink-soft">{t("limitsNote")}</p>
        {facts.limitExample ? (
          <Notice tone="warn">
            {t("limitExample", { type: LIMIT_EXAMPLES.find((e) => e.type === facts.limitExample!.type)!.label[locale] })} <span dir="ltr">({facts.limitExample.verses.join(", ")})</span>
          </Notice>
        ) : null}
        {!r ? (
          pending
        ) : !r.M7.applies ? (
          <p>{t("limitsNo")} {r.M7.reasoning}</p>
        ) : (
          <div className="space-y-2" data-testid="limits">
            <p><Chip tone="green">{r.M7.type ? LIMIT_EXAMPLES.find((e) => e.type === r.M7.type)!.label[locale] : "—"}</Chip></p>
            {r.M7.lower ? <p><strong className="text-emerald-900">{t("lower")}:</strong> {r.M7.lower}</p> : null}
            {r.M7.upper ? <p><strong className="text-emerald-900">{t("upper")}:</strong> {r.M7.upper}</p> : null}
            {r.M7.reasoning ? <p className="whitespace-pre-line leading-relaxed">{r.M7.reasoning}</p> : null}
            {r.M7.classical ? (
              <div className="rounded-xl border border-line/70 p-3">
                <p className="text-sm font-medium text-emerald-900">{t("classicalFiqh")}</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{r.M7.classical}</p>
              </div>
            ) : null}
          </div>
        )}
      </Mode>
      ) : null}

      {/* 8. Context and structure */}
      {show("M8") ? (
      <Mode id="M8" n={8} title={t("modes.M8")} tag={t("tags.text")} open>
        {commentary(
          r ? (
            <>
              {items(r.M8.items, (k) => <Chip tone={r.M8.items[k].kind === "observation" ? "green" : "gold"}>{t(`kinds.${r.M8.items[k].kind}`)}</Chip>)}
              <div className="rounded-xl border border-line/70 p-3">
                <p className="text-sm font-medium text-emerald-900">{t("occasion")}</p>
                <p className="mt-1 text-xs text-ink-soft">{r.M8.occasion.status === "reported" ? t("occasionReported") : t("occasionNone")}</p>
                <p className="mt-2 whitespace-pre-line leading-relaxed">{r.M8.occasion.text}</p>
              </div>
            </>
          ) : null,
        )}
      </Mode>
      ) : null}

      {/* 9. Reflection */}
      {show("M9") ? (
      <Mode id="M9" n={9} title={t("modes.M9")} tag={t("tags.reading")} open>
        <Notice tone="warn">{t("reflectionNote")}</Notice>
        {!r ? (
          pending
        ) : r.M9 === null ? (
          <p className="text-sm text-ink-soft">{t("reflectionOff")}</p>
        ) : (
          items(r.M9, (k) => <Chip tone={r.M9![k].basis === "explicit_text" || r.M9![k].basis === "linguistic" ? "green" : r.M9![k].basis === "scientific_research" ? "gold" : "plain"}>{t(`bases.${r.M9![k].basis}`)}</Chip>)
        )}
      </Mode>
      ) : null}

      {/* 10. Research trail */}
      {show("M10") ? (
      <Mode id="M10" n={10} title={t("modes.M10")} tag={t("tags.summary")} open>
        {!r ? (
          pending
        ) : (
          <>
            <div>
              <Sub>{t("concept")}</Sub>
              <ul className="mt-2 list-disc space-y-2 ps-6">
                {r.M10.concept.map((m, i) => <li key={i} className="leading-relaxed">{m.text}{from(m.from)}</li>)}
              </ul>
            </div>
            <div>
              <Sub>{t("steps")}</Sub>
              <ol className="mt-2 list-decimal space-y-2 ps-6" data-testid="trail">
                {r.M10.steps.map((m, i) => <li key={i} className="leading-relaxed">{m.text}{from(m.from)}</li>)}
              </ol>
            </div>
            <div>
              <Sub>{t("open")}</Sub>
              {r.M10.open.length ? <ul className="mt-2 list-disc space-y-1 ps-6">{r.M10.open.map((o, i) => <li key={i}>{o}</li>)}</ul> : <p className="mt-2 text-sm text-ink-soft">—</p>}
            </div>
          </>
        )}
      </Mode>
      ) : null}
      {stored ? <p className="text-xs text-ink-soft" dir="ltr">{stored.model}</p> : null}
    </div>
  );
}
