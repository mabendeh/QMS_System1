"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { AnalysisParams, Facts, Report, StoredReport } from "@/lib/analysis/report";
import { formatNumber, rootHref, verseHref } from "@/lib/format";
import { buttonClass, buttonGhostClass, Notice } from "../ui";

type Props = { params: AnalysisParams; facts: Facts; initial: StoredReport | null; canGenerate: boolean; aiConfigured: boolean };

const spaced = (root: string) => [...root].join(" ");

function Layer({ n, title, tag, open, children }: { n: number; title: string; tag: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="paper group" open={open} data-layer={n}>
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

/** The seven-layer report: computed facts are always shown; commentary appears once generated. */
export function AnalysisView({ params, facts, initial, canGenerate, aiConfigured }: Props) {
  const t = useTranslations("analysis");
  const locale = useLocale() as "ar" | "en";
  const [stored, setStored] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r: Report | undefined = stored?.report;
  const num = (x: number) => formatNumber(locale, x);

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

  function print() {
    document.querySelectorAll<HTMLDetailsElement>("details[data-layer]").forEach((d) => (d.open = true));
    window.print();
  }

  const exportQuery = new URLSearchParams({
    surah: String(params.surah), from: String(params.from), to: String(params.to), window: String(params.window),
    depth: params.depth, lenses: params.lenses ? "1" : "0", strict: params.strict ? "1" : "0", locale: params.locale,
  });

  const items = (rows: Report["L2"]) => (
    <ul className="space-y-3">
      {rows.map((i) => (
        <li key={i.id} id={i.id} className="rounded-xl border border-line/70 p-3">
          <p className="leading-relaxed">
            <span className="me-2 rounded bg-parchment px-1.5 py-0.5 text-xs text-ink-soft" dir="ltr">{i.id}</span>
            {i.label ? <strong className="me-1 text-emerald-900">{i.label}:</strong> : null}
            <span className="whitespace-pre-line">{i.text}</span>
          </p>
          <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs" dir="ltr">
            {i.evidence.length ? (
              i.evidence.map((e) => (
                <span key={e.id} className={`rounded-full px-2 py-0.5 ${e.ok ? "bg-emerald-50 text-emerald-800" : "bg-paper text-danger ring-1 ring-danger/30 line-through"}`}>{e.id}</span>
              ))
            ) : (
              <span className="rounded-full bg-gold-50 px-2 py-0.5 text-ink" dir={locale === "ar" ? "rtl" : "ltr"}>{t("noEvidence")}</span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );

  const commentary = (children: ReactNode) => (
    <div className="space-y-3">
      <Sub>{t("commentary")}</Sub>
      {r ? children : <p className="text-sm text-ink-soft">{t("notGenerated")}</p>}
    </div>
  );

  const from = (ids: string[]) =>
    ids.length ? (
      <span className="ms-2 inline-flex flex-wrap gap-1 text-xs" dir="ltr">
        {ids.map((id) => (
          <a key={id} href={`#${id}`} className="rounded bg-parchment px-1.5 py-0.5 text-emerald-800 underline-offset-2 hover:underline"
            onClick={() => { const d = document.getElementById(id)?.closest("details"); if (d) d.open = true; }}>{id}</a>
        ))}
      </span>
    ) : (
      <span className="ms-2 rounded bg-gold-50 px-1.5 py-0.5 text-xs">{t("untraced")}</span>
    );

  const removedTotal = r ? Object.values(r.removed).reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="space-y-4" data-testid="analysis-report">
      <div className="paper space-y-3 p-5 sm:p-6 print:hidden">
        {r ? (
          <Notice tone="warn">{stored?.verification === "reviewed" ? t("reviewed") : t("disclaimer")}</Notice>
        ) : !aiConfigured ? (
          <Notice>{t("notConfigured")}</Notice>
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
            <span dir="ltr">
              ({Object.entries(r.removed).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ")})
            </span>
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <a href={`/api/analysis/export?${exportQuery}&format=json`} className={buttonGhostClass}>JSON</a>
          <a href={`/api/analysis/export?${exportQuery}&format=md`} className={buttonGhostClass}>Markdown</a>
          <button type="button" onClick={print} className={buttonGhostClass}>{t("print")}</button>
        </div>
      </div>

      <Layer n={1} title={t("layers.L1")} tag={t("tags.text")} open>
        <div className="space-y-2">
          {facts.before.map((v) => (
            <p key={v.key} className="quran text-lg text-ink-soft" lang="ar">
              {v.text} <Link href={verseHref(params.surah, v.ayah)} className="text-xs" dir="ltr">({v.key})</Link>
            </p>
          ))}
          <div className="rounded-xl bg-emerald-50 p-3">
            {facts.verses.slice(0, 60).map((v) => (
              <p key={v.key} className="quran text-2xl" lang="ar">
                {v.text} <Link href={verseHref(params.surah, v.ayah)} className="text-xs text-emerald-800" dir="ltr">({v.key})</Link>
              </p>
            ))}
            {facts.verses.length > 60 ? <p className="mt-2 text-sm text-ink-soft">{t("moreVerses", { n: num(facts.verses.length - 60) })}</p> : null}
          </div>
          {facts.after.map((v) => (
            <p key={v.key} className="quran text-lg text-ink-soft" lang="ar">
              {v.text} <Link href={verseHref(params.surah, v.ayah)} className="text-xs" dir="ltr">({v.key})</Link>
            </p>
          ))}
        </div>
        <p className="text-sm text-ink-soft">
          {locale === "ar" ? `سورة ${facts.surah.nameAr}` : facts.surah.transliteration} · {t(`revelation.${facts.surah.revelation}`)} · {t("verseCount", { n: num(facts.surah.verses) })}
        </p>
        {facts.refrains.length ? (
          <p className="text-sm">
            {t("refrains")}{" "}
            {facts.refrains.map((x) => (
              <span key={x.key} className="me-2" dir="ltr">{x.key} ×{x.count}</span>
            ))}
          </p>
        ) : null}
        {commentary(
          r ? (
            <>
              {items(r.L1.items)}
              <div className="rounded-xl border border-line/70 p-3">
                <p className="text-sm font-medium text-emerald-900">{t("occasion")}</p>
                <p className="mt-1 text-xs text-ink-soft">{r.L1.occasion.status === "reported" ? t("occasionReported") : t("occasionNone")}</p>
                <p className="mt-2 whitespace-pre-line leading-relaxed">{r.L1.occasion.text}</p>
              </div>
            </>
          ) : null,
        )}
      </Layer>

      <Layer n={2} title={t("layers.L2")} tag={t("tags.text")}>
        {facts.detail ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-ink-soft">
                <tr>
                  <th className="p-1.5 text-start font-normal">{t("cols.word")}</th>
                  <th className="p-1.5 text-start font-normal">{t("cols.root")}</th>
                  <th className="p-1.5 text-start font-normal">{t("cols.pos")}</th>
                  <th className="p-1.5 text-start font-normal">{t("cols.pattern")}</th>
                </tr>
              </thead>
              <tbody>
                {facts.words.map((w) => (
                  <tr key={`${w.key}:${w.position}`} className="border-t border-line/60">
                    <td className="p-1.5">
                      <Link href={verseHref(params.surah, Number(w.key.split(":")[1]), w.position)} className="quran text-xl hover:text-emerald-700" lang="ar">{w.text}</Link>
                    </td>
                    <td className="p-1.5">
                      {w.root ? <Link href={rootHref(w.root)} className="ar-inline text-emerald-800 underline-offset-4 hover:underline" lang="ar">{spaced(w.root)}</Link> : "—"}
                    </td>
                    <td className="p-1.5">{w.pos[locale]}</td>
                    <td className="p-1.5" dir="ltr">{w.pattern ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t("largeRange")}</p>
        )}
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
        {commentary(r ? items(r.L2) : null)}
      </Layer>

      <Layer n={3} title={t("layers.L3")} tag={t("tags.text")}>
        {facts.particles.length ? (
          <ul className="flex flex-wrap gap-2">
            {facts.particles.map((p) => (
              <li key={`${p.form}|${p.label.en}`} className="inline-flex items-baseline gap-2 rounded-full border border-line bg-ivory px-3 py-1 text-sm">
                <span className="quran text-lg leading-normal" lang="ar">{p.form}</span>
                <span className="text-xs text-ink-soft">{p.label[locale]} ×{num(p.count)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t("noParticles")}</p>
        )}
        {commentary(r ? items(r.L3) : null)}
      </Layer>

      <Layer n={4} title={t("layers.L4")} tag={t("tags.text")}>
        <p className="text-sm text-ink-soft">{t("crossNote")}</p>
        {facts.crossRefs.length ? (
          <ul className="space-y-3" data-testid="cross-refs">
            {facts.crossRefs.map((c) => {
              const x = r?.L4.find((y) => y.ref === c.key);
              const root = x?.shared ?? c.sharedRoots[0];
              return (
                <li key={c.key} id={x?.id} className="rounded-xl border border-line/70 p-3">
                  <Link href={verseHref(c.surah, c.ayah, c.positions[root])} className="text-sm text-emerald-700 underline underline-offset-4" dir="ltr">{c.key}</Link>
                  <p className="quran text-lg" lang="ar">{c.text}</p>
                  <p className="text-xs text-ink-soft">
                    {t("sharedRoots")}:{" "}
                    {c.sharedRoots.map((s) => (
                      <Link key={s} href={verseHref(c.surah, c.ayah, c.positions[s])} className="ar-inline me-2 underline-offset-4 hover:underline" lang="ar">{spaced(s)}</Link>
                    ))}
                  </p>
                  {x ? (
                    <p className="mt-2 leading-relaxed">
                      <span className="me-2 rounded bg-parchment px-1.5 py-0.5 text-xs text-ink-soft" dir="ltr">{x.id}</span>
                      <span className="me-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">{t(`relations.${x.relation}`)}</span>
                      {x.text}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t("noCross")}</p>
        )}
        {!r ? <p className="text-sm text-ink-soft">{t("notGenerated")}</p> : null}
      </Layer>

      <Layer n={5} title={t("layers.L5")} tag={t("tags.reading")}>
        <Notice tone="warn">{t("lensNote")}</Notice>
        {!r ? (
          <p className="text-sm text-ink-soft">{t("notGenerated")}</p>
        ) : r.L5 === null ? (
          <p className="text-sm text-ink-soft">{t("lensOff")}</p>
        ) : (
          <ul className="space-y-3">
            {r.L5.map((i) => (
              <li key={i.id} id={i.id} className="rounded-xl border border-line/70 p-3">
                <p className="mb-1.5 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded bg-parchment px-1.5 py-0.5 text-ink-soft" dir="ltr">{i.id}</span>
                  <span className="rounded-full bg-paper px-2 py-0.5 ring-1 ring-line">{t(`lenses.${i.lens}`)}</span>
                  <span className={`rounded-full px-2 py-0.5 ${i.confidence === "explicit_text" ? "bg-emerald-100 text-emerald-900" : i.confidence === "induction" ? "bg-gold-50 ring-1 ring-gold-soft" : "bg-paper text-danger ring-1 ring-danger/30"}`}>
                    {t(`confidence.${i.confidence}`)}
                  </span>
                </p>
                <p className="whitespace-pre-line leading-relaxed">{i.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Layer>

      <Layer n={6} title={t("layers.L6")} tag={t("tags.summary")}>
        <p className="text-sm text-ink-soft">{t("schoolsNote")}</p>
        {!r ? (
          <p className="text-sm text-ink-soft">{t("notGenerated")}</p>
        ) : !r.L6.disagreement ? (
          <p>{t("noDisagreement")}</p>
        ) : (
          <>
            {r.L6.crux ? <p className="leading-relaxed"><strong className="text-emerald-900">{t("crux")}:</strong> {r.L6.crux}</p> : null}
            <ul className="space-y-2">
              {r.L6.positions.map((p, i) => (
                <li key={i} className="rounded-xl border border-line/70 p-3">
                  <strong className="text-emerald-900">{t(`schools.${p.school}`)}:</strong> <span className="whitespace-pre-line">{p.text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Layer>

      <Layer n={7} title={t("layers.L7")} tag={t("tags.summary")} open>
        {!r ? (
          <p className="text-sm text-ink-soft">{t("notGenerated")}</p>
        ) : (
          <>
            <div>
              <Sub>{t("meaning")}</Sub>
              <ul className="mt-2 list-disc space-y-2 ps-6">
                {r.L7.meaning.map((m, i) => (
                  <li key={i} className="leading-relaxed">{m.text}{from(m.from)}</li>
                ))}
              </ul>
            </div>
            <div>
              <Sub>{t("benefits")}</Sub>
              <ul className="mt-2 list-disc space-y-2 ps-6">
                {r.L7.benefits.map((b, i) => (
                  <li key={i} className="leading-relaxed">
                    <span className="me-2 rounded-full bg-parchment px-2 py-0.5 text-xs">{t(`benefitKinds.${b.kind}`)}</span>
                    {b.text}{from(b.from)}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <Sub>{t("open")}</Sub>
              {r.L7.open.length ? (
                <ul className="mt-2 list-disc space-y-1 ps-6">{r.L7.open.map((o, i) => <li key={i}>{o}</li>)}</ul>
              ) : (
                <p className="mt-2 text-sm text-ink-soft">—</p>
              )}
            </div>
          </>
        )}
      </Layer>
      {stored ? <p className="text-xs text-ink-soft" dir="ltr">{stored.model}</p> : null}
    </div>
  );
}
