import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Card, Container, inputClass, Notice, SectionTitle } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getComparison } from "@/lib/analysis/report-input";
import { formatNumber, rootHref, verseHref } from "@/lib/format";
import { getSurahs, getVerses } from "@/lib/quran/data";
import { compareTerms, PAIRS, termFromInput, type Comparison, type Occurrence, type TermProfile } from "@/lib/quran/terms";
import { CONCEPTS, SUMMARY_STATUS } from "@/lib/shahrour/library";

type Props = PageProps<"/[locale]/compare">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "compare" });
  return { title: t("title") };
}

/** Which library concepts bear on each preset pair. */
const PAIR_CONCEPTS: Record<string, string[]> = { "kitab-quran": ["kitab", "quran"], "nabi-rasul": ["nubuwwa-risala"] };

const LIMIT = 30;

/** A verse with the given word positions highlighted. */
async function Verse({ surah, ayah, marks }: { surah: number; ayah: number; marks: Record<number, "a" | "b"> }) {
  const v = (await getVerses(surah))[ayah - 1];
  return (
    <p className="quran text-xl leading-loose" lang="ar">
      {v.words.map((w, i) => {
        const m = marks[i + 1];
        return (
          <span key={i} className={m === "a" ? "rounded bg-emerald-100 px-0.5 text-emerald-950" : m === "b" ? "rounded bg-gold-50 px-0.5 ring-1 ring-gold-soft" : undefined}>
            {v.tanzilWords?.[i] ?? w.text}{" "}
          </span>
        );
      })}
    </p>
  );
}

export default async function ComparePage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("compare");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const num = (n: number) => formatNumber(locale, n);
  const surahs = await getSurahs();
  const name = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);

  const pairId = one(sp.pair);
  const preset = PAIRS.find((p) => p.id === pairId);
  let comparison: Comparison | null = null;
  let notFound = false;
  if (preset) comparison = await getComparison(preset.id);
  else if (one(sp.a) && one(sp.b)) {
    const [a, b] = await Promise.all([termFromInput(one(sp.a)), termFromInput(one(sp.b))]);
    if (a && b) comparison = await compareTerms(a, b);
    notFound = !comparison;
  }
  const showAll = one(sp.all);
  const concepts = CONCEPTS.filter((c) => (PAIR_CONCEPTS[pairId] ?? (preset ? ["non-synonymy"] : [])).includes(c.id));

  const side = (p: TermProfile, tone: "a" | "b") => (
    <Card>
      <h2 className="font-display text-2xl">
        <span className={tone === "a" ? "rounded bg-emerald-100 px-1.5 text-emerald-950" : "rounded bg-gold-50 px-1.5 ring-1 ring-gold-soft"} lang="ar">{p.term.label}</span>
      </h2>
      <p className="mt-2 text-sm">
        <Link href={rootHref(p.term.root)} className="ar-inline text-emerald-700 underline underline-offset-4" lang="ar">{[...p.term.root].join(" ")}</Link>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <dt className="text-ink-soft">{t("occurrences")}</dt><dd className="tabular-nums">{num(p.count)}</dd>
        <dt className="text-ink-soft">{t("verses")}</dt><dd className="tabular-nums">{num(p.verses)}</dd>
        <dt className="text-ink-soft">{t("meccanMedinan")}</dt><dd className="tabular-nums">{num(p.meccan)} / {num(p.medinan)}</dd>
      </dl>
      <h3 className="mt-4 text-sm font-medium text-ink-soft">{t("forms")}</h3>
      <p className="mt-1 flex flex-wrap gap-2">
        {p.forms.map((f) => <span key={f.lemma} className="rounded-full border border-line px-2.5 py-0.5 text-sm"><span className="ar-inline" lang="ar">{f.lemma}</span> <span className="text-xs text-ink-soft">{num(f.count)}</span></span>)}
      </p>
      <h3 className="mt-4 text-sm font-medium text-ink-soft">{t("distinctive")}</h3>
      {p.distinctive.length ? (
        <p className="mt-1 flex flex-wrap gap-2">
          {p.distinctive.map((d) => (
            <Link key={d.root} href={rootHref(d.root)} className="rounded-full border border-line px-2.5 py-0.5 text-sm hover:border-gold-soft">
              <span className="ar-inline" lang="ar">{[...d.root].join(" ")}</span> <span className="text-xs text-ink-soft tabular-nums">{num(d.here)} / {num(d.there)}</span>
            </Link>
          ))}
        </p>
      ) : <p className="mt-1 text-sm text-ink-soft">—</p>}
    </Card>
  );

  const occurrences = async (p: TermProfile, tone: "a" | "b", key: "a" | "b") => {
    const byVerse = new Map<string, Occurrence[]>();
    for (const o of p.occurrences) byVerse.set(o.key, [...(byVerse.get(o.key) ?? []), o]);
    const list = [...byVerse.values()];
    const shown = showAll === key ? list : list.slice(0, LIMIT);
    return (
      <Card>
        <SectionTitle sub={t("occurrencesNote")}>{t("occurrencesOf", { term: p.term.label, n: num(list.length) })}</SectionTitle>
        <ul className="space-y-3">
          {await Promise.all(
            shown.map(async (os) => {
              const o = os[0];
              return (
                <li key={o.key} className="border-b border-line/60 pb-3 last:border-0">
                  <p className="flex flex-wrap gap-3 text-sm">
                    <Link href={verseHref(o.surah, o.ayah, o.position)} className="text-emerald-700 underline underline-offset-4">{name(o.surah)} <span dir="ltr">{o.key}</span></Link>
                    <Link href={{ pathname: "/analysis", query: { surah: String(o.surah), from: String(o.ayah) } }} className="text-xs text-ink-soft underline underline-offset-4">{t("analyse")}</Link>
                  </p>
                  <Verse surah={o.surah} ayah={o.ayah} marks={Object.fromEntries(os.map((x) => [x.position, tone]))} />
                </li>
              );
            }),
          )}
        </ul>
        {list.length > LIMIT && showAll !== key ? (
          <Link href={{ pathname: "/compare", query: { ...(preset ? { pair: preset.id } : { a: one(sp.a), b: one(sp.b) }), all: key } }} className="mt-3 inline-block text-sm text-emerald-700 underline underline-offset-4">
            {t("showAll", { n: num(list.length) })}
          </Link>
        ) : null}
      </Card>
    );
  };

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>

      <div className="mt-6 flex flex-wrap gap-2">
        {PAIRS.map((p) => (
          <Link key={p.id} href={{ pathname: "/compare", query: { pair: p.id } }} aria-current={p.id === pairId ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${p.id === pairId ? "border-emerald-800 bg-emerald-800 text-ivory" : "border-line bg-paper hover:border-gold-soft"}`}>
            <span className="ar-inline" lang="ar">{p.a.label} / {p.b.label}</span>
          </Link>
        ))}
      </div>
      <form method="get" className="paper mt-4 flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm"><span className="mb-1 block text-ink-soft">{t("termA")}</span><input name="a" defaultValue={one(sp.a)} placeholder="قلب" className={inputClass} lang="ar" /></label>
        <label className="text-sm"><span className="mb-1 block text-ink-soft">{t("termB")}</span><input name="b" defaultValue={one(sp.b)} placeholder="فؤاد" className={inputClass} lang="ar" /></label>
        <button type="submit" className={buttonClass}>{t("submit")}</button>
        <p className="w-full text-xs text-ink-soft">{t("inputHint")}</p>
      </form>

      <div className="mt-6 space-y-6">
        {notFound ? <Notice tone="warn">{t("notFound")}</Notice> : null}
        {!comparison && !notFound ? <Notice>{t("pick")}</Notice> : null}
        {comparison ? (
          <>
            <Notice tone="warn">{t("caution")}</Notice>
            <div className="grid gap-6 md:grid-cols-2" data-testid="compare-sides">
              {side(comparison.a, "a")}
              {side(comparison.b, "b")}
            </div>
            <Card>
              <SectionTitle sub={t("sharedNote")}>{t("shared")}</SectionTitle>
              <p className="flex flex-wrap gap-2">
                {comparison.shared.length ? comparison.shared.map((s) => (
                  <Link key={s.root} href={rootHref(s.root)} className="rounded-full border border-line px-2.5 py-0.5 text-sm">
                    <span className="ar-inline" lang="ar">{[...s.root].join(" ")}</span> <span className="text-xs text-ink-soft tabular-nums">{num(s.a)} / {num(s.b)}</span>
                  </Link>
                )) : "—"}
              </p>
            </Card>
            <Card data-testid="together">
              <SectionTitle sub={t("togetherNote")}>{t("togetherTitle", { n: num(comparison.together.length) })}</SectionTitle>
              {comparison.together.length ? (
                <ul className="space-y-3">
                  {await Promise.all(
                    comparison.together.map(async (x) => (
                      <li key={x.key} className="border-b border-line/60 pb-3 last:border-0">
                        <p className="flex flex-wrap gap-3 text-sm">
                          <Link href={verseHref(x.surah, x.ayah)} className="text-emerald-700 underline underline-offset-4">{name(x.surah)} <span dir="ltr">{x.key}</span></Link>
                          <Link href={{ pathname: "/analysis", query: { surah: String(x.surah), from: String(x.ayah) } }} className="text-xs text-ink-soft underline underline-offset-4">{t("analyse")}</Link>
                        </p>
                        <Verse surah={x.surah} ayah={x.ayah} marks={{ [x.a]: "a", [x.b]: "b" }} />
                      </li>
                    )),
                  )}
                </ul>
              ) : <p className="text-sm text-ink-soft">{t("neverTogether")}</p>}
            </Card>
            {concepts.length ? (
              <Card>
                <SectionTitle sub={SUMMARY_STATUS[locale]}>{t("framework")}</SectionTitle>
                {concepts.map((c) => (
                  <div key={c.id} className="mb-4 space-y-1.5 text-sm leading-relaxed last:mb-0">
                    <h3 className="font-display text-lg text-emerald-900">{c.term[locale]}</h3>
                    <p><strong>{t("his")}:</strong> {c.shahrour[locale]}</p>
                    <p><strong>{t("mainstream")}:</strong> {c.mainstream[locale]}</p>
                    <p><strong>{t("critique")}:</strong> {c.critique[locale]}</p>
                  </div>
                ))}
              </Card>
            ) : null}
            <div className="grid gap-6 lg:grid-cols-2">
              {await occurrences(comparison.a, "a", "a")}
              {await occurrences(comparison.b, "b", "b")}
            </div>
          </>
        ) : null}
      </div>
    </Container>
  );
}
