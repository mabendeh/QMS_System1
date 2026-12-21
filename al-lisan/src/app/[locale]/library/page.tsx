import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Card, Container, inputClass, Notice, SectionTitle } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getVerifiedPassages } from "@/lib/analysis/report-store";
import { CATEGORIES, CONCEPTS, LIMIT_EXAMPLES, SUMMARY_STATUS, WORKS, type Category } from "@/lib/shahrour/library";

type Props = PageProps<"/[locale]/library">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "library" });
  return { title: t("title") };
}

const strip = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[آأإٱ]/g, "ا").toLowerCase();

export default async function LibraryPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("library");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim();
  const category = CATEGORIES.includes(one(sp.category) as Category) ? (one(sp.category) as Category) : null;
  const conceptId = one(sp.concept);

  const concepts = CONCEPTS.filter(
    (c) =>
      (!category || c.category === category) &&
      (!conceptId || c.id === conceptId) &&
      (!q || [c.term, c.shahrour, c.mainstream, c.critique, c.open].some((b) => strip(b.ar).includes(strip(q)) || strip(b.en).includes(strip(q))) || c.verses.includes(q)),
  );
  const passages = await getVerifiedPassages();
  const workTitle = (id: string) => WORKS.find((w) => w.id === id)?.title[locale] ?? id;

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <div className="mt-4"><Notice tone="warn">{t("status")}</Notice></div>

      <form method="get" className="paper mt-6 flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm"><span className="mb-1 block text-ink-soft">{t("search")}</span><input name="q" defaultValue={q} className={inputClass} /></label>
        <label className="text-sm">
          <span className="mb-1 block text-ink-soft">{t("category")}</span>
          <select name="category" defaultValue={category ?? ""} className={inputClass}>
            <option value="">{t("all")}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </select>
        </label>
        <button type="submit" className={buttonClass}>{t("submit")}</button>
      </form>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4" data-testid="concepts">
          {concepts.length ? concepts.map((c) => (
            <Card key={c.id} id={c.id}>
              <p className="text-xs text-ink-soft">{t(`categories.${c.category}`)}</p>
              <h2 className="font-display text-2xl text-emerald-900">{c.term[locale]}</h2>
              <p className="mt-1 text-xs text-ink-soft">{SUMMARY_STATUS[locale]}</p>
              <dl className="mt-3 space-y-3 leading-relaxed">
                <div><dt className="text-sm font-medium text-emerald-900">{t("his")}</dt><dd>{c.shahrour[locale]}</dd></div>
                <div><dt className="text-sm font-medium text-emerald-900">{t("mainstream")}</dt><dd>{c.mainstream[locale]}</dd></div>
                <div><dt className="text-sm font-medium text-emerald-900">{t("critique")}</dt><dd>{c.critique[locale]}</dd></div>
                <div><dt className="text-sm font-medium text-emerald-900">{t("open")}</dt><dd>{c.open[locale]}</dd></div>
              </dl>
              {c.verses.length ? (
                <p className="mt-3 flex flex-wrap gap-2 text-sm" dir="ltr">
                  {c.verses.map((v) => {
                    const [s, a] = v.split(":");
                    return <Link key={v} href={{ pathname: "/analysis", query: { surah: s, from: a } }} className="rounded-full border border-line px-2.5 py-0.5 text-emerald-800 hover:border-gold-soft">{v}</Link>;
                  })}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-ink-soft">{t("works")}: {c.works.map(workTitle).join("؛ ")}</p>
            </Card>
          )) : <Notice>{t("noResults")}</Notice>}

          <Card id="limits">
            <SectionTitle sub={SUMMARY_STATUS[locale]}>{t("limitsTitle")}</SectionTitle>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <tbody>
                  {LIMIT_EXAMPLES.map((e) => (
                    <tr key={e.type} className="border-t border-line/60">
                      <td className="p-2 font-medium text-emerald-900">{e.label[locale]}</td>
                      <td className="p-2">{e.topic[locale]}</td>
                      <td className="p-2" dir="ltr">
                        {e.verses.map((v) => {
                          const [s, a] = v.split(":");
                          return <Link key={v} href={{ pathname: "/analysis", query: { surah: s, from: a } }} className="me-2 text-emerald-700 underline underline-offset-4">{v}</Link>;
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <SectionTitle sub={t("worksNote")}>{t("worksTitle")}</SectionTitle>
            <ul className="space-y-3 text-sm">
              {WORKS.map((w) => (
                <li key={w.id}>
                  <p className="font-medium">{w.title[locale]}</p>
                  <p className="text-ink-soft">{w.year}{w.publisher ? ` · ${w.publisher[locale]}` : ""}{w.note ? ` · ${w.note[locale]}` : ""}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card data-testid="passages">
            <SectionTitle sub={t("passagesNote")}>{t("passagesTitle")}</SectionTitle>
            {passages.length ? (
              <ul className="space-y-3 text-sm">
                {passages.map((p) => (
                  <li key={p.id} className="border-b border-line/60 pb-3 last:border-0">
                    <p className="font-medium">{workTitle(p.work)}{p.edition ? `، ${p.edition}` : ""}{p.chapter ? `، ${p.chapter}` : ""}، {t("page")} {p.page}</p>
                    {p.quotation ? <blockquote className="mt-1 border-s-2 border-gold-soft ps-3">{p.quotation}</blockquote> : null}
                    <p className="mt-1 text-ink-soft">{p.summary}</p>
                    <p className="mt-1 text-xs" dir="ltr">{p.verses.join(", ")}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-soft">{t("noPassages")}</p>}
          </Card>
        </aside>
      </div>
    </Container>
  );
}
