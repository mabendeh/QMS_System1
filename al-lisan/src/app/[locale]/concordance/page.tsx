import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Container, inputClass } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { rootHref } from "@/lib/format";
import { toArabicDigits } from "@/lib/quran/arabic";
import { BY, collocates, distribution, findHits, kwic, parseQuery } from "@/lib/quran/concordance";
import { getSurahs } from "@/lib/quran/data";

type Props = PageProps<"/[locale]/concordance">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "concordance" });
  return { title: t("title"), description: t("lead") };
}

const PAGE = 50;
const POS = ["", "N", "V", "P", "PN", "ADJ"] as const;

/**
 * Concordance (الكشّاف السياقي): find a word, root, dictionary entry or phrase across the Quran,
 * see every occurrence in context, how it is distributed, and which words keep it company.
 * /concordance?q=صبر&by=root&window=3&page=2
 */
export default async function ConcordancePage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("concordance");
  const raw = await searchParams;
  const sp = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const query = parseQuery(sp);
  const surahs = await getSurahs();
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const dec = (x: number, d = 1) => (locale === "ar" ? toArabicDigits(x.toFixed(d)) : x.toFixed(d));
  const sname = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);

  const hits = query ? await findHits(query) : [];
  const page = Math.max(1, Number(sp.page) || 1);
  const pages = Math.ceil(hits.length / PAGE);
  const [lines, dist, colls] = query && hits.length
    ? await Promise.all([kwic(hits.slice((page - 1) * PAGE, page * PAGE)), distribution(hits), collocates(hits, query.window ?? 3)])
    : [[], null, []];
  const qs = (over: Record<string, string>) => ({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== undefined)) as Record<string, string>, ...over });
  const maxBar = dist?.bySurah[0]?.n ?? 1;

  const examples: [string, string, string][] = [["صبر", "root", t("ex.root")], ["رَحْمٰن", "lemma", t("ex.lemma")], ["حقا علينا", "phrase", t("ex.phrase")], ["*قلوب*", "word", t("ex.word")]];

  return (
    <Container className="py-10">
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>

      <form method="get" className="paper mt-6 grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-6">
        <label className="text-sm text-ink-soft lg:col-span-2">{t("q")}
          <input name="q" defaultValue={query?.q ?? ""} required className={inputClass} lang="ar" dir="rtl" placeholder={t("qHint")} />
        </label>
        <label className="text-sm text-ink-soft">{t("by")}
          <select name="by" defaultValue={query?.by ?? "word"} className={inputClass}>
            {BY.map((b) => <option key={b} value={b}>{t(`byOpt.${b}`)}</option>)}
          </select>
        </label>
        <label className="text-sm text-ink-soft">{t("pos")}
          <select name="pos" defaultValue={query?.pos ?? ""} className={inputClass}>
            {POS.map((p) => <option key={p} value={p}>{t(`posOpt.${p || "all"}`)}</option>)}
          </select>
        </label>
        <label className="text-sm text-ink-soft">{t("rev")}
          <select name="rev" defaultValue={query?.rev ?? ""} className={inputClass}>
            <option value="">{t("revAll")}</option><option value="meccan">{t("meccan")}</option><option value="medinan">{t("medinan")}</option>
          </select>
        </label>
        <label className="text-sm text-ink-soft">{t("window")}
          <select name="window" defaultValue={String(query?.window ?? 3)} className={inputClass}>
            {[1, 2, 3, 4, 5].map((w) => <option key={w} value={w}>±{n(w)}</option>)}
          </select>
        </label>
        <label className="text-sm text-ink-soft">{t("from")}<input name="from" type="number" min={1} max={114} defaultValue={query?.from ?? ""} className={inputClass} dir="ltr" /></label>
        <label className="text-sm text-ink-soft">{t("to")}<input name="to" type="number" min={1} max={114} defaultValue={query?.to ?? ""} className={inputClass} dir="ltr" /></label>
        <div className="flex items-end lg:col-span-4"><button className={buttonClass}>{t("search")}</button></div>
      </form>

      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-soft">{t("examples")}</span>
        {examples.map(([q, by, label]) => <Link key={q} href={{ pathname: "/concordance", query: { q, by } }} className="rounded-full border border-line bg-paper px-3 py-1 hover:border-gold-soft"><span lang="ar">{q}</span> <span className="text-xs text-ink-soft">({label})</span></Link>)}
      </p>

      {query && !hits.length ? <p className="mt-8 rounded-2xl bg-gold-50 p-4">{t("none")}</p> : null}

      {query && hits.length && dist ? (
        <div className="mt-8 space-y-8" data-testid="concordance">
          <section className="grid gap-3 sm:grid-cols-4">
            {[[t("hits"), n(hits.length)], [t("verses"), n(dist.verses)], [t("surahs"), n(dist.bySurah.length)], [t("mecMed"), `${n(dist.meccan)} / ${n(dist.medinan)}`]].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-line bg-paper p-4"><div className="font-display text-3xl text-emerald-800 tabular-nums">{v}</div><div className="text-sm text-ink-soft">{k}</div></div>
            ))}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-3xl border border-line bg-paper p-5">
              <h2 className="font-display text-2xl text-emerald-900">{t("distTitle")}</h2>
              <p className="text-xs text-ink-soft">{t("distNote")}</p>
              <ul className="mt-4 space-y-2">
                {dist.bySurah.slice(0, 12).map((d) => (
                  <li key={d.s} className="grid grid-cols-[7rem_1fr_6rem] items-center gap-3 text-sm">
                    <Link href={{ pathname: "/concordance", query: qs({ from: String(d.s), to: String(d.s), page: "1" }) }} className="truncate text-emerald-800 hover:underline">{sname(d.s)}</Link>
                    <div className="h-3 rounded-full bg-parchment"><div className="h-3 rounded-full bg-emerald-700" style={{ width: `${(d.n / maxBar) * 100}%` }} /></div>
                    <span className="text-xs tabular-nums text-ink-soft"><strong className="text-ink">{n(d.n)}</strong> <span dir="ltr">({dec(d.per1000)}‰)</span></span>
                  </li>
                ))}
              </ul>
              {dist.bySurah.length > 12 ? <p className="mt-2 text-xs text-ink-soft">{t("moreSurahs", { n: n(dist.bySurah.length - 12) })}</p> : null}
            </section>

            <section className="min-w-0 rounded-3xl border border-line bg-paper p-5">
              <h2 className="font-display text-2xl text-emerald-900">{t("collTitle")}</h2>
              <p className="text-xs leading-6 text-ink-soft">{t("collNote", { w: n(query.window ?? 3) })}</p>
              {colls.length ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[460px] text-sm">
                    <thead className="text-xs text-ink-soft">
                      <tr>{["lemma", "before", "after", "observed", "expected", "ll", "mi"].map((c) => <th key={c} className="p-1.5 text-start font-normal">{t(`col.${c}`)}</th>)}</tr>
                    </thead>
                    <tbody>
                      {colls.map((c) => (
                        <tr key={c.lemma} className="border-t border-line/60">
                          <td className="p-1.5">
                            <Link href={{ pathname: "/concordance", query: { q: c.lemma, by: "lemma" } }} className="quran text-lg text-emerald-900 hover:underline" lang="ar">{c.lemma}</Link>
                            {c.root ? <Link href={rootHref(c.root)} className="ms-2 text-xs text-ink-soft hover:underline" lang="ar">{[...c.root].join(" ")}</Link> : null}
                          </td>
                          <td className="p-1.5 tabular-nums">{n(c.left)}</td>
                          <td className="p-1.5 tabular-nums">{n(c.right)}</td>
                          <td className="p-1.5 tabular-nums font-semibold">{n(c.observed)}</td>
                          <td className="p-1.5 tabular-nums text-ink-soft">{dec(c.expected, 2)}</td>
                          <td className="p-1.5 tabular-nums">{dec(c.ll)}</td>
                          <td className="p-1.5 tabular-nums text-ink-soft">{dec(c.mi, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="mt-3 text-sm text-ink-soft">{t("noColl")}</p>}
            </section>
          </div>

          <section className="rounded-3xl border border-line bg-paper p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl text-emerald-900">{t("kwicTitle")}</h2>
              <a href={`/api/concordance?${new URLSearchParams(qs({}))}`} className="rounded-full border border-line px-4 py-2 text-sm text-emerald-800 hover:border-emerald-600" data-testid="export">{t("export")}</a>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm" data-testid="kwic">
                <tbody>
                  {lines.map((l) => (
                    <tr key={`${l.start}`} className="border-t border-line/60 align-baseline">
                      <td className="w-24 p-1.5 text-xs"><Link href={{ pathname: "/study", query: { s: String(l.s), a: String(l.a) } }} className="text-emerald-700 hover:underline">{sname(l.s)} {n(l.a)}</Link></td>
                      <td className="quran p-1.5 text-end text-lg text-ink-soft" lang="ar">{l.left.join(" ")}</td>
                      <td className="quran whitespace-nowrap p-1.5 text-center text-xl" lang="ar"><span className="rounded-md bg-emerald-100 px-1.5 text-emerald-950">{l.match.join(" ")}</span></td>
                      <td className="quran p-1.5 text-start text-lg text-ink-soft" lang="ar">{l.right.join(" ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 ? (
              <nav aria-label={t("pages")} className="mt-4 flex flex-wrap items-center gap-1.5">
                {Array.from({ length: Math.min(pages, 30) }, (_, i) => i + 1).map((p) => (
                  <Link key={p} href={{ pathname: "/concordance", query: qs({ page: String(p) }) }} aria-current={p === page ? "page" : undefined} className={`min-w-9 rounded-full px-3 py-1 text-center text-sm tabular-nums ${p === page ? "bg-emerald-900 text-ivory" : "border border-line hover:border-emerald-600"}`}>{n(p)}</Link>
                ))}
                {pages > 30 ? <span className="text-xs text-ink-soft">{t("moreViaExport")}</span> : null}
              </nav>
            ) : null}
          </section>

          <p className="text-xs leading-6 text-ink-soft">{t("method")}</p>
        </div>
      ) : null}
    </Container>
  );
}
