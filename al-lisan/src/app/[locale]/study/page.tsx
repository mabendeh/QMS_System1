import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { SurahPicker } from "@/components/study/SurahPicker";
import { SurahSidebar } from "@/components/study/SurahSidebar";
import { TafsirPanel } from "@/components/tafsir/TafsirPanel";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { rootHref, verseHref } from "@/lib/format";
import { toArabicDigits } from "@/lib/quran/arabic";
import { getSurahs, getVerses } from "@/lib/quran/data";
import { getRelatedVerses } from "@/lib/quran/related";
import { getSurahProfile } from "@/lib/quran/structure";
import { CONFIDENCE_LABEL, TYPE_COLOR, TYPE_LABEL, VERSE_TYPES, type VerseType } from "@/lib/quran/verse-type-meta";
import { getAllMixes, getPassagesOfType } from "@/lib/quran/verse-types";
import { getReviewedStudy } from "@/lib/research/review";
import { getPromises, PROMISE_LABEL } from "@/lib/quran/promises";
import { verseConcepts } from "@/lib/atlas/index";
import { categoryById, conceptById } from "@/lib/atlas/taxonomy";
import { conceptsFor } from "@/lib/shahrour/library";
import { getShahrourReading } from "@/lib/shahrour/reading";
import { getTafsirsLight } from "@/lib/tafsir/fetch";
import { BIQAI, getSurahMaqsad } from "@/lib/tafsir/maqsad";
import { getSurahIntros } from "@/lib/tafsir/surah";

type Props = PageProps<"/[locale]/study">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "study" });
  return { title: t("title"), description: t("lead") };
}

const Panel = ({ title, children, id, note }: { title: string; children: ReactNode; id?: string; note?: string }) => (
  <section id={id} className="scroll-mt-4 rounded-3xl border border-line bg-paper p-5 sm:p-6" data-testid={id}>
    <h3 className="font-display text-xl text-emerald-900 sm:text-2xl">{title}</h3>
    <div className="mt-3">{children}</div>
    {note ? <p className="mt-4 text-xs leading-6 text-ink-soft">{note}</p> : null}
  </section>
);

const Box = ({ title, sub, icon, children, more }: { title: string; sub: string; icon: string; children: ReactNode; more?: { href: string; label: string } }) => (
  <section className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_12px_30px_-26px_rgba(8,38,28,0.7)]">
    <header className="flex items-center justify-between gap-3 bg-emerald-900 px-4 py-2.5 text-paper">
      <span className="min-w-0">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-[11px] text-emerald-100">{sub}</span>
      </span>
      <span aria-hidden className="text-lg text-gold-soft">{icon}</span>
    </header>
    <div className="flex-1 p-4 text-sm leading-7">{children}</div>
    {more ? (
      <div className="px-4 pb-3">
        <a href={more.href} className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs text-emerald-800 hover:border-gold-soft">{more.label} ›</a>
      </div>
    ) : null}
  </section>
);

/** A ring of the kinds of discourse in a surah: each arc as long as its share of verses. */
function Donut({ mix }: { mix: Record<VerseType, number> }) {
  const total = VERSE_TYPES.reduce((x, k) => x + mix[k], 0) || 1;
  const r = 34, c = 2 * Math.PI * r;
  const kinds = VERSE_TYPES.filter((k) => mix[k] > 0);
  const lens = kinds.map((k) => (mix[k] / total) * c);
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((x, y) => x + y, 0));
  return (
    <svg viewBox="0 0 90 90" className="size-24 shrink-0 -rotate-90" aria-hidden>
      <circle cx="45" cy="45" r={r} fill="none" stroke="var(--color-parchment)" strokeWidth="14" />
      {kinds.map((k, i) => (
        <circle key={k} cx="45" cy="45" r={r} fill="none" stroke={TYPE_COLOR[k]} strokeWidth="14" strokeDasharray={`${lens[i]} ${c - lens[i]}`} strokeDashoffset={-starts[i]} />
      ))}
    </svg>
  );
}

const Chip = ({ type, locale, small }: { type: VerseType; locale: "ar" | "en"; small?: boolean }) => (
  <span className={`inline-flex items-center rounded-full text-paper ${small ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"}`} style={{ background: TYPE_COLOR[type] }}>{TYPE_LABEL[type][locale]}</span>
);

/**
 * Study the Quran in two levels.
 * Level 1, a surah (/study?s=91): profile, aim (al-Biqa'i), what the classical commentators open it
 * with, contemporary readings (Shahrour), the flow of its passages, its kinds of discourse.
 * Level 2, a verse (/study?s=91&a=9): text, context, words, kind of discourse with its evidence,
 * nine classical tafsirs and Shahrour, thematic tartil, and the trail of sources.
 * /study?type=story lists every passage of one kind across the Quran.
 */
export default async function StudyPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("study");
  const tt = await getTranslations("tafsir");
  const tOther = await getTranslations({ locale: locale === "ar" ? "en" : "ar", namespace: "study" });
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const surahs = await getSurahs();
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const s = Number(one(sp.s));
  const meta = s >= 1 && s <= surahs.length ? surahs[s - 1] : null;
  const sname = (k: number) => (locale === "ar" ? surahs[k - 1].nameAr : surahs[k - 1].transliteration);
  const kind = (VERSE_TYPES as readonly string[]).includes(one(sp.type)) ? (one(sp.type) as VerseType) : null;

  const intro = (
    <>
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>
    </>
  );
  const kindFilter = (
    <nav aria-label={t("byKind")} className="mt-6 flex flex-wrap gap-2">
      <span className="self-center text-sm text-ink-soft">{t("byKind")}</span>
      {VERSE_TYPES.filter((k) => k !== "general").map((k) => (
        <Link key={k} href={{ pathname: "/study", query: { type: k } }} aria-current={kind === k ? "page" : undefined} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${kind === k ? "border-emerald-700 bg-emerald-50" : "border-line bg-paper hover:border-gold-soft"}`}>
          <span className="size-2.5 rounded-full" style={{ background: TYPE_COLOR[k] }} />
          {TYPE_LABEL[k][locale]}
        </Link>
      ))}
    </nav>
  );

  // Explore by kind of discourse.
  if (!meta && kind) {
    const passages = await getPassagesOfType(kind);
    const verses = passages.reduce((a, p) => a + p.to - p.from + 1, 0);
    return (
      <Container className="py-10">
        {intro}
        {kindFilter}
        <section className="mt-6 rounded-3xl border border-line bg-paper p-6" data-testid="kind-index">
          <h2 className="flex flex-wrap items-center gap-3 font-display text-3xl text-emerald-950"><Chip type={kind} locale={locale} /> {TYPE_LABEL[kind][locale]}</h2>
          <p className="mt-2 text-sm text-ink-soft">{t("kindCount", { p: n(passages.length), v: n(verses), s: n(new Set(passages.map((p) => p.surah)).size) })}</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {passages.slice(0, 120).map((p) => (
              <li key={`${p.surah}:${p.from}`}>
                <Link href={{ pathname: "/study", query: { s: String(p.surah), a: String(p.from) } }} className="block rounded-2xl border border-line p-3 transition-colors hover:border-emerald-600">
                  <span className="font-semibold text-emerald-900">{sname(p.surah)}</span> <span className="text-sm tabular-nums text-ink-soft">{p.from === p.to ? n(p.from) : `${n(p.from)}–${n(p.to)}`}</span>
                  {p.names.length ? <span className="mt-1 block text-sm" lang="ar">{p.names.join("، ")}</span> : null}
                  {p.triggers.length ? <span className="quran mt-1 block text-sm text-ink-soft" lang="ar">{p.triggers.join(" · ")}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
          {passages.length > 120 ? <p className="mt-4 text-sm text-ink-soft">{t("kindMore", { n: n(passages.length - 120) })}</p> : null}
          <p className="mt-4 text-xs leading-6 text-ink-soft">{t("kindNote")}</p>
        </section>
      </Container>
    );
  }

  // Level 0: pick a surah.
  if (!meta) {
    const mixes = await getAllMixes();
    return (
      <Container className="py-10">
        {intro}
        {kindFilter}
        <div className="mt-8">
          <SurahPicker surahs={surahs.map((x, i) => ({ number: x.number, nameAr: x.nameAr, transliteration: x.transliteration, revelation: x.revelation, verses: x.verses, mix: mixes[i] }))} />
        </div>
      </Container>
    );
  }

  const [study, maqsad, profile, verses, intros] = await Promise.all([getReviewedStudy(s), getSurahMaqsad(s), getSurahProfile(s, 8), getVerses(s), getSurahIntros(s)]);
  const a = Math.min(Math.max(Number(one(sp.a)) || 0, 0), meta.verses);
  const verse = a ? verses[a - 1] : null;
  const cls = a ? study.verses[a - 1] : null;
  const seg = a ? study.segments.find((g) => a >= g.from && a <= g.to) : null;
  const [tafsirs, shahrour, related] = a ? await Promise.all([getTafsirsLight(s, a), getShahrourReading(s, a), getRelatedVerses(s, a, 6)]) : [null, null, null];
  const promise = a ? (await getPromises()).find((p) => p.key === `${s}:${a}`) ?? null : null;
  const atlasTopics = a ? await verseConcepts(s, a) : [];
  const ta = await getTranslations("atlas");
  const relatedTexts = related ? await Promise.all(related.map(async (r) => ({ ...r, text: (await getVerses(r.surah))[r.ayah - 1]?.text ?? "" }))) : [];
  const surahConcepts = conceptsFor(verses.flatMap((v) => v.words.map((w) => ({ root: w.root ?? null, lemma: w.lemma ?? null }))), verses.map((v) => v.key));
  const mainKinds = VERSE_TYPES.filter((k) => k !== "general" && study.mix[k] > 0).sort((x, y) => study.mix[y] - study.mix[x]).slice(0, 3);
  const at = (ayah?: number) => ({ pathname: "/study" as const, query: ayah ? { s: String(s), a: String(ayah) } : { s: String(s) } });
  const total = study.verses.length;
  /** The verse list shows each verse's opening words only: the full text is one tap away, and long surahs stay light. */
  const opening = (text: string) => {
    const w = text.split(" ");
    return w.length > 9 ? `${w.slice(0, 9).join(" ")} …` : text;
  };
  const surahHeader = (
    <header className="rounded-3xl bg-emerald-900 p-5 text-paper sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">{locale === "ar" ? `سورة ${meta.nameAr}` : `Surah ${meta.transliteration}`}</h1>
          <p className="mt-1 text-emerald-100">{locale === "ar" ? meta.transliteration : meta.nameAr} · {meta.nameEn}</p>
        </div>
        <div className="flex gap-2 text-sm">
          {s > 1 ? <Link href={{ pathname: "/study", query: { s: String(s - 1) } }} className="rounded-full border border-emerald-700 px-3 py-1.5">{t("prevSurah")}</Link> : null}
          {s < 114 ? <Link href={{ pathname: "/study", query: { s: String(s + 1) } }} className="rounded-full border border-emerald-700 px-3 py-1.5">{t("nextSurah")}</Link> : null}
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [t("position"), t("positionVal", { n: n(s) })],
          [t("versesLabel"), n(meta.verses)],
          [t("revLabel"), t(`rev.${meta.revelation}`)],
          [t("mainKind"), mainKinds.length ? TYPE_LABEL[mainKinds[0]][locale] : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-emerald-800/70 px-3 py-2">
            <dt className="text-xs text-emerald-100">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </header>
  );

  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 sm:py-8">
      <nav className="text-sm text-ink-soft" aria-label={t("crumbs")}>
        <Link href="/study" className="underline underline-offset-4">{t("title")}</Link> › <Link href={at()} className="underline underline-offset-4">{sname(s)}</Link>
        {a ? <> › {t("verseN", { n: n(a) })}</> : null}
      </nav>

      {/* On a phone the surah comes first, then its verses, then the research. */}
      <div className="mt-4 lg:hidden">{surahHeader}</div>
      <div className="mt-4 grid gap-5 lg:grid-cols-[220px_290px_minmax(0,1fr)] xl:grid-cols-[230px_320px_minmax(0,1fr)]">
        {/* Surahs */}
        <aside className="hidden rounded-3xl border border-line bg-paper p-3 lg:block">
          <p className="mb-2 px-1 text-sm font-semibold text-emerald-900">{t("step1")}</p>
          <SurahSidebar surahs={surahs.map(({ number, nameAr, transliteration, verses: v }) => ({ number, nameAr, transliteration, verses: v }))} current={s} />
        </aside>

        {/* Verses */}
        <aside className="rounded-3xl border border-line bg-paper p-3" aria-label={t("pickVerse")}>
          <p className="mb-2 px-1 text-sm font-semibold text-emerald-900">{t("pickVerse")}</p>
          <ol className="max-h-[38vh] space-y-1.5 overflow-y-auto pe-1 lg:max-h-[78vh]" data-testid="verse-picker">
            {verses.map((v, i) => {
              const c = study.verses[i];
              const on = v.ayah === a;
              return (
                <li key={v.ayah}>
                  <Link href={at(v.ayah)} aria-current={on ? "true" : undefined} className={`flex gap-2.5 rounded-2xl p-2.5 transition-colors ${on ? "bg-emerald-50 ring-2 ring-emerald-700" : "hover:bg-ivory"}`}>
                    <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full text-xs tabular-nums text-paper" style={{ background: TYPE_COLOR[c.type] }} title={TYPE_LABEL[c.type][locale]}>{n(v.ayah)}</span>
                    <span className="quran line-clamp-2 text-lg leading-9" lang="ar">{opening(v.text)}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Workspace */}
        <div className="min-w-0 space-y-5">
          <div className="hidden lg:block">{surahHeader}</div>

          {verse && cls ? (
            <div className="space-y-5" id="verse" data-testid="study-verse">
              <Panel title={t("verseTitle", { s: sname(s), a: n(a) })}>
                <p className="quran rounded-2xl bg-emerald-50 p-4 text-center text-3xl leading-[2.2]" lang="ar">{verse.text}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {a > 1 ? <Link href={at(a - 1)} className="rounded-full border border-line px-4 py-2 text-sm hover:border-emerald-600">{t("prevVerse")}</Link> : null}
                  {a < meta.verses ? <Link href={at(a + 1)} className="rounded-full border border-line px-4 py-2 text-sm hover:border-emerald-600">{t("nextVerse")}</Link> : null}
                  <Link href={at()} className="rounded-full border border-line px-4 py-2 text-sm hover:border-emerald-600">{t("backToSurah")}</Link>
                  <Link href={{ pathname: "/analysis", query: { surah: String(s), from: String(a), to: String(a) } }} className="rounded-full bg-emerald-800 px-4 py-2 text-sm text-paper hover:bg-emerald-700">{t("deepAnalysis")}</Link>
                </div>
              </Panel>

              {promise ? (
                <section className="rounded-3xl border border-gold-soft bg-gold-50/60 p-5" data-testid="verse-promise">
                  <p className="text-sm font-semibold text-emerald-900">{t("promiseTitle")}</p>
                  <p className="quran mt-2 text-xl leading-[2.1]" lang="ar">{promise.phrases.join(" … ")}</p>
                  <p className="mt-2 flex flex-wrap gap-2">
                    {promise.kinds.map((k) => (
                      <Link key={k} href={{ pathname: "/promises", query: { k } }} className="rounded-full bg-paper px-3 py-1 text-xs ring-1 ring-gold-soft hover:ring-gold">{PROMISE_LABEL[k][locale]}</Link>
                    ))}
                  </p>
                  <p className="mt-2 text-xs leading-6 text-ink-soft">{t("promiseNote")}</p>
                </section>
              ) : null}

              <div className="grid gap-5 xl:grid-cols-2">
                <Panel title={t("context")} id="verse-context">
                  {a > 1 ? <p className="quran text-lg leading-9 text-ink-soft" lang="ar">{verses[a - 2].text} <span className="text-xs">({n(a - 1)})</span></p> : <p className="text-sm text-ink-soft">{t("startOfSurah")}</p>}
                  <p className="quran my-2 rounded-xl bg-emerald-50 px-3 text-lg leading-9" lang="ar">{verse.text} <span className="text-xs">({n(a)})</span></p>
                  {a < meta.verses ? <p className="quran text-lg leading-9 text-ink-soft" lang="ar">{verses[a].text} <span className="text-xs">({n(a + 1)})</span></p> : <p className="text-sm text-ink-soft">{t("endOfSurah")}</p>}
                  {seg ? (
                    <p className="mt-3 text-sm">
                      {t("inSection", { from: n(seg.from), to: n(seg.to) })} <Chip type={seg.type} locale={locale} small />
                    </p>
                  ) : null}
                </Panel>

                <Panel title={t("kindTitle")} id="verse-kind" note={t("kindVerseNote")}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-ink-soft">{t("primary")}</span> <Chip type={cls.type} locale={locale} />
                    <span className="rounded-full bg-parchment px-2 py-0.5 text-xs">{CONFIDENCE_LABEL[cls.confidence][locale]}</span>
                    {cls.review === "approved" ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900" data-testid="reviewed">✓ {t("reviewed")}</span>
                    ) : (
                      <span className="rounded-full bg-gold-50 px-2 py-0.5 text-xs ring-1 ring-gold-soft">{t("unreviewed")}</span>
                    )}
                  </p>
                  {cls.review === "rejected" ? <p className="mt-2 text-sm text-danger">{t("rejectedByReviewer")}</p> : null}
                  {cls.note ? <p className="mt-2 text-sm"><span className="text-ink-soft">{t("reviewerNote")}</span> {cls.note}</p> : null}
                  {cls.secondary.length ? (
                    <p className="mt-2 flex flex-wrap items-center gap-2"><span className="text-sm text-ink-soft">{t("secondary")}</span> {cls.secondary.map((k) => <Chip key={k} type={k} locale={locale} small />)}</p>
                  ) : null}
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {(Object.entries(cls.evidence) as [VerseType, string[]][]).map(([k, ws]) => (
                      <li key={k}><span className="font-medium" style={{ color: TYPE_COLOR[k] }}>{TYPE_LABEL[k][locale]}:</span> <span className="quran" lang="ar">{ws.join("، ")}</span></li>
                    ))}
                    {!Object.keys(cls.evidence).length ? <li className="text-ink-soft">{t("classedNone")}</li> : null}
                  </ul>
                </Panel>
              </div>

              <Panel title={ta("verseTopics")} id="verse-topics" note={ta("verseTopicsNote")}>
                {atlasTopics.length ? (
                  <ul className="flex flex-wrap gap-2" data-testid="verse-topics">
                    {atlasTopics.map((x) => {
                      const c = conceptById.get(x.id)!;
                      return (
                        <li key={x.id}>
                          <Link href={`/atlas/${x.id.replace(".", "/")}`} className="flex items-baseline gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-sm hover:border-emerald-600">
                            <span className="text-xs text-ink-soft">{categoryById.get(c.category)!.icon}</span>
                            <span className="text-emerald-900">{c.name[locale]}</span>
                            <span className="quran text-base text-ink-soft" lang="ar">{x.words.map((k) => verse.tanzilWords?.[k] ?? verse.words[k].text).join("، ")}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-soft">—</p>
                )}
              </Panel>

              <Panel title={t("words")} id="verse-words" note={t("wordsNote")}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead className="text-xs text-ink-soft"><tr><th className="p-1.5 text-start font-normal">{t("colWord")}</th><th className="p-1.5 text-start font-normal">{t("colRoot")}</th><th className="p-1.5 text-start font-normal">{t("colForm")}</th></tr></thead>
                    <tbody>
                      {verse.words.map((w, i) => (
                        <tr key={i} className="border-t border-line/60">
                          <td className="p-1.5"><Link href={verseHref(s, a, i + 1)} className="quran text-xl hover:text-emerald-700" lang="ar">{verse.tanzilWords?.[i] ?? w.text}</Link></td>
                          <td className="p-1.5">{w.root ? <Link href={rootHref(w.root)} className="ar-inline text-emerald-800 underline-offset-4 hover:underline" lang="ar">{[...w.root].join(" ")}</Link> : "—"}</td>
                          <td className="p-1.5 text-xs">{w.stem ? `${w.stem.posTerm[locale]}${w.stem.aspect ? ` · ${w.stem.aspect[locale]}` : ""}${w.lemma ? ` · ${w.lemma}` : ""}` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel title={t("whatTheySay")} id="verse-tafsir">
                <p className="mb-4 text-sm text-ink-soft">{t("whatTheySayLead")}</p>
                {tafsirs ? <TafsirPanel key={`${s}:${a}`} texts={tafsirs.map(({ source, text, filedUnder }) => ({ source, text, filedUnder }))} surah={s} ayah={a} shahrour={shahrour ?? undefined} /> : null}
              </Panel>

              <Panel title={t("tartil")} id="verse-tartil" note={t("tartilNote")}>
                {relatedTexts.length ? (
                  <ul className="space-y-3">
                    {relatedTexts.map((r) => (
                      <li key={r.key} className="rounded-2xl border border-line p-3">
                        <Link href={{ pathname: "/study", query: { s: String(r.surah), a: String(r.ayah) } }} className="text-sm font-semibold text-emerald-800 hover:underline">{sname(r.surah)} · {n(r.ayah)}</Link>
                        <p className="quran mt-1 text-lg leading-9" lang="ar">{r.text}</p>
                        <p className="text-xs text-ink-soft">{t("shared")} <span className="ar-inline" lang="ar">{r.sharedRoots.map((x) => [...x].join(" ")).join("، ")}</span></p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-ink-soft">{t("noTartil")}</p>}
              </Panel>

              <Panel title={t("trail")} id="verse-trail">
                <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-7">
                  <li>{t("trail1")}</li>
                  <li>{t("trail2")}</li>
                  <li>{t("trail3")}</li>
                  <li>{t("trail4")}</li>
                  <li>{t("trail5")}</li>
                </ol>
                <p className="mt-3 rounded-xl bg-gold-50 px-3 py-2 text-xs leading-6">{t("noSynthesis")}</p>
              </Panel>
            </div>
          ) : (
            <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">{t("pickHint")}</p>
          )}

          {/* The whole surah, as in the approved mock-up: tabs, a summary banner, then two rows of cards. */}
          <nav aria-label={t("tabsLabel")} className="flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-paper p-1.5" id="overview">
            {[
              ["#overview", t("tabOverview"), "▦"],
              ["#surah-heritage", t("tabHeritage"), "❖"],
              ["#surah-contemporary", t("tabShahrour"), "⚖"],
              ["#surah-flow", t("tabFlow"), "⇄"],
              ...(a ? [["#verse", t("tabVerse"), "۝"]] : []),
            ].map(([href, label, icon], k) => (
              <a key={href} href={href} className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm ${k === 0 ? "bg-emerald-900 text-ivory" : "text-emerald-900 hover:bg-emerald-50"}`}>
                <span aria-hidden className={k === 0 ? "text-gold-soft" : "text-gold"}>{icon}</span>
                {label}
              </a>
            ))}
          </nav>

          <section className="grid overflow-hidden rounded-3xl border border-gold-soft bg-gold-50/40 sm:grid-cols-[minmax(0,1fr)_200px]" data-testid="surah-aim">
            <div className="p-5 sm:p-6">
              <h3 className="flex items-baseline gap-2 font-display text-2xl text-emerald-900">{t("summary")} <span className="text-xs font-sans text-ink-soft">{tOther("summary")}</span></h3>
              {maqsad ? (
                <details className="group mt-3">
                  <summary className="cursor-pointer list-none">
                    <p className="line-clamp-4 text-lg leading-9 group-open:line-clamp-none" lang="ar">{maqsad}</p>
                    <span className="mt-1 inline-block text-xs text-emerald-700 underline underline-offset-4 group-open:hidden">{t("readMore")}</span>
                  </summary>
                </details>
              ) : <p className="mt-3 text-sm text-ink-soft">{t("aimNone")}</p>}
              {maqsad ? <p className="mt-3 text-xs text-ink-soft">{t("aim")}: {BIQAI.author[locale]}، {BIQAI.title[locale]} ({tt("died", { ah: n(BIQAI.died.ah), ce: n(BIQAI.died.ce) })}) · {t("aimNote")}</p> : null}
              <p className="mt-1 text-xs leading-6 text-ink-soft">{t("aimOne")}</p>
            </div>
            <div aria-hidden className="hidden items-center justify-center bg-gradient-to-br from-emerald-800 to-emerald-950 p-6 sm:flex">
              <span className="font-display text-5xl leading-tight text-gold-soft" lang="ar">{meta.nameAr}</span>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Box title={t("heritageShort")} sub={tOther("heritageShort")} icon="❖" more={{ href: "#surah-heritage", label: t("viewMore") }}>
              {intros.length ? (
                <ul className="space-y-2.5">
                  {intros.slice(0, 3).map((x) => (
                    <li key={x.source.id}><strong className="text-emerald-900">{x.source.author[locale]}:</strong> <span className="line-clamp-2" lang="ar">{x.excerpt}</span></li>
                  ))}
                </ul>
              ) : <p className="text-ink-soft">{t("heritageNone")}</p>}
            </Box>

            <Box title={t("contemporaryShort")} sub={tOther("contemporaryShort")} icon="⚖" more={{ href: "#surah-contemporary", label: t("viewMore") }}>
              {surahConcepts.length ? (
                <ul className="list-disc space-y-1.5 ps-5">
                  {surahConcepts.slice(0, 4).map((c) => <li key={c.id}><strong className="text-emerald-900">{t("shahrourOn", { c: c.term[locale] })}</strong> <span className="line-clamp-2">{c.shahrour[locale]}</span></li>)}
                </ul>
              ) : <p className="text-ink-soft">{t("contemporaryNone")}</p>}
              <p className="mt-2 text-xs text-ink-soft">{t("summariesOnly")}</p>
            </Box>

            <Box title={t("flowTitle")} sub={tOther("flowTitle")} icon="⇄" more={{ href: "#surah-flow", label: t("viewMore") }}>
              <ol className="space-y-1.5">
                {study.segments.slice(0, 8).map((g, k) => (
                  <li key={g.from}>
                    <Link href={at(g.from)} className="flex items-center gap-2 hover:text-emerald-700">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full text-[10px] text-paper" style={{ background: TYPE_COLOR[g.type] }}>{n(k + 1)}</span>
                      <span className="flex-1 truncate">{g.title ? g.title[locale] : TYPE_LABEL[g.type][locale]}{!g.title && g.names.length ? ` · ${g.names.slice(0, 2).join("، ")}` : ""}</span>
                      <span className="text-xs tabular-nums text-ink-soft">{g.from === g.to ? n(g.from) : `${n(g.from)}–${n(g.to)}`}</span>
                    </Link>
                  </li>
                ))}
              </ol>
              {study.segments.length > 8 ? <p className="mt-1 text-xs text-ink-soft">{t("morePassages", { n: n(study.segments.length - 8) })}</p> : null}
            </Box>

            <Box title={t("mixTitle")} sub={tOther("mixTitle")} icon="◔">
              <div className="flex items-center gap-4">
                <Donut mix={study.mix} />
                <ul className="flex-1 space-y-1 text-xs">
                  {VERSE_TYPES.filter((k) => study.mix[k] > 0).sort((x, y) => study.mix[y] - study.mix[x]).slice(0, 5).map((k) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: TYPE_COLOR[k] }} />
                      <span className="flex-1 truncate">{TYPE_LABEL[k][locale]}</span>
                      <span className="tabular-nums">{n(Math.round((study.mix[k] / total) * 100))}٪</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-xs leading-5 text-ink-soft">{t("mixShort")}</p>
            </Box>

            <Box title={t("keyThemes")} sub={tOther("keyThemes")} icon="◈">
              <p className="flex flex-wrap gap-2">
                {(profile?.distinctiveRoots ?? []).slice(0, 8).map((d) => (
                  <Link key={d.root} href={rootHref(d.root)} className="ar-inline rounded-full border border-gold-soft bg-gold-50 px-3 py-1 text-sm hover:border-gold" lang="ar">{[...d.root].join(" ")}</Link>
                ))}
              </p>
              <p className="mt-3 text-xs leading-5 text-ink-soft">{t("keyThemesNote")}</p>
            </Box>

            <Box title={t("neighbors")} sub={tOther("neighbors")} icon="⛓">
              <ul className="space-y-2">
                {s > 1 ? <li><Link href={{ pathname: "/study", query: { s: String(s - 1) } }} className="text-emerald-800 hover:underline">{t("prevSurah")}: {sname(s - 1)}</Link></li> : null}
                {s < 114 ? <li><Link href={{ pathname: "/study", query: { s: String(s + 1) } }} className="text-emerald-800 hover:underline">{t("nextSurah")}: {sname(s + 1)}</Link></li> : null}
                <li><Link href={verseHref(s, 1)} className="text-emerald-800 hover:underline">{t("readSurah")}</Link></li>
                <li><Link href={{ pathname: "/analysis", query: { surah: String(s), scope: "surah" } }} className="text-emerald-800 hover:underline">{t("analyseSurah")}</Link></li>
              </ul>
            </Box>
          </div>

          <Panel title={t("flowTitle")} id="surah-flow" note={t("flowNote")}>
            <p className="text-sm text-ink-soft">{t("flowLead")}</p>
            {/* Map view: the surah as one band, each passage as wide as its verses. */}
            <div className="mt-4 flex h-9 w-full overflow-hidden rounded-xl" role="list" aria-label={t("mapView")}>
              {study.segments.map((g) => (
                <Link key={g.from} role="listitem" href={at(g.from)} title={`${TYPE_LABEL[g.type][locale]} ${n(g.from)}–${n(g.to)}`} className="h-full border-e border-paper/60 transition-opacity hover:opacity-80" style={{ width: `${((g.to - g.from + 1) / total) * 100}%`, background: TYPE_COLOR[g.type], outline: a >= g.from && a <= g.to ? "3px solid #08261c" : undefined, outlineOffset: -3 }} />
              ))}
            </div>
            {/* Timeline view. */}
            <ol className="relative mt-5 space-y-3 border-s-2 border-line ps-5">
              {study.segments.map((g, i) => {
                const active = a >= g.from && a <= g.to;
                const prev = study.segments[i - 1];
                return (
                  <li key={g.from} className="relative">
                    <span className="absolute -start-[1.72rem] top-3 size-3 rounded-full ring-4 ring-paper" style={{ background: TYPE_COLOR[g.type] }} />
                    <Link href={at(g.from)} className={`block rounded-2xl border p-3 transition-colors ${active ? "border-emerald-700 bg-emerald-50" : "border-line hover:border-gold-soft"}`}>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums text-emerald-900">{g.from === g.to ? t("verseN", { n: n(g.from) }) : t("versesRange", { from: n(g.from), to: n(g.to) })}</span>
                        <Chip type={g.type} locale={locale} small />
                        {g.reviewed ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-900">✓ {t("reviewed")}</span> : null}
                        {prev && prev.type !== g.type ? <span className="text-xs text-ink-soft">{t("turnFrom", { k: TYPE_LABEL[prev.type][locale] })}</span> : null}
                      </span>
                      {g.title ? <span className="mt-1 block font-semibold text-emerald-950">{g.title[locale]}</span> : null}
                      {g.names.length ? <span className="mt-1 block text-sm"><span className="text-ink-soft">{t("characters")}</span> <span lang="ar">{g.names.join("، ")}</span></span> : null}
                      {g.triggers.length ? <span className="quran mt-1 block text-base text-ink-soft" lang="ar">{g.triggers.join(" · ")}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Panel>

          <Panel title={t("heritage")} id="surah-heritage" note={t("heritageNote")}>
            {intros.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {intros.map((x) => (
                  <li key={x.source.id} className="rounded-2xl border border-line p-4">
                    <p className="font-semibold text-emerald-900">{x.source.author[locale]} <span className="text-xs font-normal text-ink-soft">· {x.source.title[locale]}</span></p>
                    <p className="mt-2 line-clamp-[8] whitespace-pre-line text-sm leading-7" lang="ar">{x.excerpt}</p>
                    <Link href={at(1)} className="mt-2 inline-block text-xs text-emerald-700 underline underline-offset-4">{t("readAtVerse1")}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-soft">{t("heritageNone")}</p>}
          </Panel>

          <Panel title={t("contemporary")} id="surah-contemporary" note={t("contemporaryNote")}>
            {surahConcepts.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {surahConcepts.map((c) => (
                  <li key={c.id} className="rounded-2xl border border-gold-soft bg-gold-50/40 p-4">
                    <p className="font-semibold text-emerald-900">{c.term[locale]}</p>
                    <p className="mt-1 line-clamp-5 text-sm leading-7">{c.shahrour[locale]}</p>
                    <Link href={{ pathname: "/library", query: { concept: c.id } }} className="mt-2 inline-block text-xs text-emerald-700 underline underline-offset-4">{tt("toLibrary")}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-soft">{t("contemporaryNone")}</p>}
          </Panel>

        </div>
      </div>
    </div>
  );
}
