import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SurahStrip } from "@/components/atlas/SurahStrip";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { conceptPassages, conceptStats, conceptTypeMix, getAtlasIndex, perSurah, relatedConcepts } from "@/lib/atlas/index";
import { categoryById, conceptById } from "@/lib/atlas/taxonomy";
import { toArabicDigits } from "@/lib/quran/arabic";
import { getSurahs } from "@/lib/quran/data";
import { TYPE_COLOR, TYPE_LABEL, VERSE_TYPES, type VerseType } from "@/lib/quran/verse-type-meta";

type Props = PageProps<"/[locale]/atlas/[category]/[concept]">;

export async function generateMetadata({ params }: Props) {
  const { locale, category, concept } = await params;
  const c = conceptById.get(`${category}.${concept}`);
  return { title: c ? c.name[locale as "ar" | "en"] : undefined };
}

const PER_PAGE = 25;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const href = (id: string) => `/atlas/${id.replace(".", "/")}`;

/**
 * A concept's research page: its vocabulary, spread, discourse mix, related concepts (by verse
 * co-occurrence), and every passage where it occurs, filterable by surah, discourse type and a
 * second concept. /atlas/self/tazkiya?surah=91&type=self&with=self.taqwa&page=2
 */
export default async function ConceptPage({ params, searchParams }: Props) {
  const { locale: loc, category, concept } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const id = `${category}.${concept}`;
  const c = conceptById.get(id);
  const cat = categoryById.get(category);
  if (!c || !cat) notFound();
  const t = await getTranslations("atlas");
  const sp = await searchParams;
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : x.toLocaleString("en"));
  const other = locale === "ar" ? "en" : "ar";

  const surahs = await getSurahs();
  const names = surahs.map((s) => (locale === "ar" ? s.nameAr : s.transliteration));
  const surahF = Number(one(sp.surah)) || undefined;
  const typeF = (VERSE_TYPES as readonly string[]).includes(one(sp.type)) ? (one(sp.type) as VerseType) : undefined;
  const withF = conceptById.has(one(sp.with)) && one(sp.with) !== id ? one(sp.with) : undefined;
  const filters = { surah: surahF && surahF <= 114 ? surahF : undefined, type: typeF, with: withF };
  const query = (over: Record<string, string | undefined>) => {
    const q: Record<string, string> = {};
    const all = { surah: filters.surah ? String(filters.surah) : undefined, type: filters.type, with: filters.with, ...over };
    for (const [k, v] of Object.entries(all)) if (v) q[k] = v;
    return q;
  };

  const idx = await getAtlasIndex();
  const [stats, mix, related, passages, strip] = await Promise.all([
    conceptStats(id),
    conceptTypeMix(id),
    relatedConcepts(id, 10),
    conceptPassages(id, filters),
    perSurah(idx.conceptVerses.get(id) ?? []),
  ]);
  const verseCount = passages.reduce((k, p) => k + p.verses.length, 0);
  const pages = Math.max(1, Math.ceil(passages.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(one(sp.page)) || 1));
  const shown = passages.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const mixTotal = Object.values(mix).reduce((a, b) => a + (b ?? 0), 0) || 1;
  const surahOptions = strip.map((k, i) => ({ s: i + 1, k })).filter((x) => x.k);

  // Radial graph: the concept in the centre, related concepts around it, edge width by strength.
  const W = 360, C = W / 2, Rr = 130;
  const maxLl = Math.max(1, ...related.map((r) => r.ll));
  const nodes = related.map((r, i) => {
    const ang = (2 * Math.PI * i) / Math.max(1, related.length) - Math.PI / 2;
    return { ...r, x: C + Rr * Math.cos(ang), y: C + Rr * Math.sin(ang) };
  });

  return (
    <Container className="py-10">
      <nav className="flex flex-wrap gap-1 text-sm text-ink-soft">
        <Link href="/atlas" className="text-emerald-800 hover:underline">{t("backAll")}</Link>
        <span aria-hidden>/</span>
        <Link href={`/atlas/${cat.id}`} className="text-emerald-800 hover:underline">{cat.name[locale]}</Link>
      </nav>
      <h1 className="mt-3 font-display text-3xl text-emerald-950 sm:text-4xl">{c.name[locale]}</h1>
      <p className="text-ink-soft" lang={other}>{c.name[other]}</p>
      <p className="mt-3 flex flex-wrap gap-2 text-sm" data-testid="concept-stats">
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("versesN", { n: n(stats.verses) })}</span>
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("wordsN", { n: n(stats.words) })}</span>
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("surahsN", { n: n(stats.surahs) })}</span>
        <span className="rounded-full border border-line bg-paper px-3 py-1">{t("meccanMedinan", { m: n(stats.meccan), d: n(stats.medinan) })}</span>
        <span className="rounded-full bg-gold-50 px-3 py-1 text-xs ring-1 ring-gold-soft">{t("statusComputed")}</span>
      </p>

      <div className="mt-8 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl border border-line bg-paper p-5" data-testid="concept-definition">
          <h2 className="font-display text-xl text-emerald-950">{t("definition")}</h2>
          <p className="text-xs text-ink-soft">{t("definitionNote")}</p>
          <ul className="mt-3 space-y-2">
            {c.terms.map((term, i) =>
              "pn" in term ? (
                <li key={i} className="flex flex-wrap items-baseline gap-2">
                  <Link href={{ pathname: "/concordance", query: { q: term.pn, by: "lemma" } }} className="quran text-2xl text-emerald-950 hover:underline" lang="ar">{term.pn}</Link>
                  <span className="text-xs text-ink-soft">{t("inConcordance")}</span>
                </li>
              ) : (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <Link href={`/root/${encodeURIComponent(term.root)}`} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm text-emerald-900 ring-1 ring-emerald-200 hover:underline" lang="ar">
                    {t("openRoot")} {[...term.root].join(" ")}
                  </Link>
                  {term.lemmas ? (
                    term.lemmas.map((l) => (
                      <Link key={l} href={{ pathname: "/concordance", query: { q: l, by: "lemma" } }} className="quran text-xl text-emerald-950 hover:underline" lang="ar">{l}</Link>
                    ))
                  ) : (
                    <span className="text-sm text-ink-soft">{t("allLemmas")}</span>
                  )}
                </li>
              ),
            )}
          </ul>
          {c.note ? <p className="mt-3 rounded-xl bg-gold-50 p-3 text-xs leading-5 text-ink ring-1 ring-gold-soft">{c.note[locale]}</p> : null}
        </section>

        <section className="min-w-0 rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-display text-xl text-emerald-950">{t("distribution")}</h2>
          <p className="mb-3 text-xs text-ink-soft">{t("distributionNote")}</p>
          <SurahStrip counts={strip} names={names} label={(_, k) => t("versesN", { n: n(k) })} />
          <h3 className="mt-5 font-semibold text-emerald-950">{t("discourse")}</h3>
          <p className="text-xs text-ink-soft">{t("discourseNote")}</p>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full" aria-hidden>
            {VERSE_TYPES.filter((x) => mix[x]).map((x) => <span key={x} style={{ width: `${((mix[x] ?? 0) / mixTotal) * 100}%`, background: TYPE_COLOR[x] }} />)}
          </div>
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs" data-testid="type-filter">
            <Link href={{ pathname: href(id), query: query({ type: undefined }) }} className={`rounded-full px-2.5 py-1 ${!typeF ? "bg-emerald-900 text-ivory" : "border border-line hover:border-emerald-600"}`}>{t("all")}</Link>
            {VERSE_TYPES.filter((x) => mix[x]).map((x) => (
              <Link key={x} href={{ pathname: href(id), query: query({ type: x }) }} className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${typeF === x ? "bg-emerald-900 text-ivory" : "border border-line hover:border-emerald-600"}`}>
                <span className="size-2 rounded-full" style={{ background: TYPE_COLOR[x] }} />
                {TYPE_LABEL[x][locale]} <span dir="ltr">{n(mix[x] ?? 0)}</span>
              </Link>
            ))}
          </p>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-paper p-5" data-testid="concept-related">
        <h2 className="font-display text-xl text-emerald-950">{t("related")}</h2>
        <p className="text-xs leading-5 text-ink-soft">{t("relatedNote")}</p>
        {related.length ? (
          <div className="mt-4 grid min-w-0 items-center gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <svg viewBox={`0 0 ${W} ${W}`} className="mx-auto w-full max-w-[360px]" role="img" aria-label={t("graph")}>
              {nodes.map((x) => <line key={x.id} x1={C} y1={C} x2={x.x} y2={x.y} stroke="#047857" strokeOpacity={0.35} strokeWidth={1 + 5 * (x.ll / maxLl)} />)}
              <circle cx={C} cy={C} r={34} fill="#064e3b" />
              <text x={C} y={C} textAnchor="middle" dominantBaseline="central" fill="#fdf8ec" fontSize={11} fontWeight={700}>{c.name[locale].slice(0, 16)}</text>
              {nodes.map((x) => {
                const rc = conceptById.get(x.id)!;
                return (
                  <a key={x.id} href={`/${locale}${href(x.id)}`}>
                    <circle cx={x.x} cy={x.y} r={24} fill="#fdf8ec" stroke="#b08d57" />
                    <text x={x.x} y={x.y} textAnchor="middle" dominantBaseline="central" fill="#064e3b" fontSize={9.5}>{rc.name[locale].slice(0, 14)}</text>
                  </a>
                );
              })}
            </svg>
            <table className="w-full text-sm">
              <thead className="text-xs text-ink-soft">
                <tr><th className="p-1.5 text-start font-normal"></th><th className="p-1.5 text-end font-normal">{t("shared")}</th><th className="p-1.5 text-end font-normal">{t("expected")}</th><th className="p-1.5 text-end font-normal">G²</th><th></th></tr>
              </thead>
              <tbody>
                {related.map((r) => {
                  const rc = conceptById.get(r.id)!;
                  return (
                    <tr key={r.id} className="border-t border-line/60">
                      <td className="p-1.5"><Link href={href(r.id)} className="text-emerald-900 hover:underline">{rc.name[locale]}</Link> <span className="text-xs text-ink-soft">· {categoryById.get(rc.category)!.name[locale]}</span></td>
                      <td className="p-1.5 text-end tabular-nums">{n(r.shared)}</td>
                      <td className="p-1.5 text-end tabular-nums text-ink-soft">{n(Math.round(r.expected * 10) / 10)}</td>
                      <td className="p-1.5 text-end tabular-nums text-ink-soft">{n(Math.round(r.ll))}</td>
                      <td className="p-1.5 text-end"><Link href={{ pathname: href(id), query: query({ with: r.id }) }} className="text-xs text-emerald-800 hover:underline">{t("showShared")}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">—</p>
        )}
      </section>

      <section className="mt-6" id="passages">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-emerald-950">{t("passages")}</h2>
            <p className="text-sm text-ink-soft" data-testid="passage-count">{t("passagesCount", { p: n(passages.length), v: n(verseCount) })}</p>
          </div>
          <form action={`/${locale}${href(id)}`} className="flex flex-wrap items-end gap-2 text-sm">
            {filters.type ? <input type="hidden" name="type" value={filters.type} /> : null}
            {filters.with ? <input type="hidden" name="with" value={filters.with} /> : null}
            <label className="flex flex-col text-xs text-ink-soft">
              {t("filterSurah")}
              <select name="surah" defaultValue={filters.surah ?? ""} className="mt-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-sm text-ink">
                <option value="">{t("all")}</option>
                {surahOptions.map((x) => <option key={x.s} value={x.s}>{n(x.s)}. {names[x.s - 1]} ({n(x.k)})</option>)}
              </select>
            </label>
            <button className="rounded-full bg-emerald-900 px-4 py-1.5 text-ivory">{t("filterSurah")} ✓</button>
          </form>
        </div>
        {filters.with || filters.type || filters.surah ? (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {filters.with ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 ring-1 ring-emerald-200">{t("filterWith")}: {conceptById.get(filters.with)!.name[locale]}</span> : null}
            {filters.type ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 ring-1 ring-emerald-200">{TYPE_LABEL[filters.type][locale]}</span> : null}
            {filters.surah ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 ring-1 ring-emerald-200">{names[filters.surah - 1]}</span> : null}
            <Link href={href(id)} className="text-emerald-800 underline">{t("clear")}</Link>
          </p>
        ) : null}

        {shown.length ? (
          <ol className="mt-4 space-y-4" data-testid="atlas-passages">
            {shown.map((p) => (
              <li key={`${p.s}:${p.from}`} className="rounded-2xl border border-line bg-paper p-4">
                <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-emerald-900">{t("passageRange", { s: names[p.s - 1], from: n(p.from), to: n(p.to) })}</span>
                  <span className="flex items-center gap-1 text-xs text-ink-soft"><span className="size-2 rounded-full" style={{ background: TYPE_COLOR[p.type] }} />{TYPE_LABEL[p.type][locale]}</span>
                </p>
                <ul className="mt-2 divide-y divide-line/60">
                  {p.verses.map((v) => (
                    <li key={v.a} className="py-2">
                      <p className="quran text-xl leading-[2.1]" lang="ar">
                        {v.words.map((w, i) => <span key={i} className={w.hit ? "rounded-md bg-emerald-100 px-1 text-emerald-950" : undefined}>{w.text} </span>)}
                        <span className="text-base text-gold"> ﴿{toArabicDigits(v.a)}﴾</span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <Link href={{ pathname: "/study", query: { s: String(v.s), a: String(v.a) } }} className="rounded-full bg-emerald-800 px-3 py-1 text-paper">{t("study")}</Link>
                        {v.others.length ? <span className="text-ink-soft">{t("alsoIn")}:</span> : null}
                        {v.others.slice(0, 8).map((o) => <Link key={o} href={href(o)} className="rounded-full border border-line px-2 py-0.5 hover:border-emerald-600">{conceptById.get(o)!.name[locale]}</Link>)}
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-ink-soft">{t("empty")}</p>
        )}

        {pages > 1 ? (
          <nav className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {page > 1 ? <Link href={{ pathname: href(id), query: query({ page: String(page - 1) }), hash: "passages" }} className="rounded-full border border-line px-3 py-1">{t("prev")}</Link> : null}
            <span className="tabular-nums text-ink-soft">{n(page)} / {n(pages)}</span>
            {page < pages ? <Link href={{ pathname: href(id), query: query({ page: String(page + 1) }), hash: "passages" }} className="rounded-full border border-line px-3 py-1">{t("next")}</Link> : null}
          </nav>
        ) : null}
      </section>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-display text-lg text-emerald-950">{t("evidence")}</h2>
          <p className="mt-1 text-sm leading-6 text-ink-soft">{t("evidenceText")}</p>
        </div>
        <div className="rounded-2xl border border-dashed border-line p-5">
          <h2 className="font-display text-lg text-emerald-950">{t("notYet")}</h2>
          <p className="mt-1 text-sm leading-6 text-ink-soft">{t("notYetText")}</p>
          {cat.deferred.length ? (
            <>
              <h3 className="mt-3 text-sm font-semibold text-emerald-950">{t("openQuestions")}</h3>
              <ul className="mt-1 list-disc ps-5 text-sm text-ink-soft">{cat.deferred.map((x) => <li key={x.en}>{x[locale]}</li>)}</ul>
            </>
          ) : null}
        </div>
      </section>
    </Container>
  );
}
