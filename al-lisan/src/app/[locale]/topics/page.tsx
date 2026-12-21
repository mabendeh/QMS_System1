import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatNumber, verseHref } from "@/lib/format";
import { getSurahs } from "@/lib/quran/data";
import { getTopic, TOPIC_GROUPS, TOPICS, type Topic } from "@/lib/quran/topics";

type Props = PageProps<"/[locale]/topics">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "topics" });
  return { title: t("title"), description: t("lead") };
}

const PAGE = 20;

export default async function TopicsPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("topics");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const num = (n: number) => formatNumber(locale, n);
  const surahs = await getSurahs();
  const name = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);

  const selected = getTopic(one(sp.t));
  const result = selected ? await selected : null;
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const pages = result ? Math.ceil(result.verses.length / PAGE) : 0;
  const shown = result ? result.verses.slice((page - 1) * PAGE, page * PAGE) : [];

  const card = (tp: Topic) => {
    const active = result?.topic.id === tp.id;
    return (
      <Link
        key={tp.id}
        href={{ pathname: "/topics", query: { t: tp.id } }}
        data-testid={`topic-${tp.id}`}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center gap-3 rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-22px_rgba(8,38,28,0.7)] ${active ? "border-emerald-700 bg-emerald-800 text-paper" : "border-line bg-paper hover:border-emerald-600"}`}
      >
        <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${active ? "bg-emerald-700 text-gold-soft" : "bg-emerald-50 text-emerald-800 group-hover:bg-emerald-100"}`}>{tp.icon}</span>
        <span className="min-w-0">
          <span className="block font-semibold">{tp.label[locale]}</span>
          <span className={`block truncate text-xs ${active ? "text-emerald-100" : "text-ink-soft"}`}>{tp.blurb[locale]}</span>
        </span>
      </Link>
    );
  };

  return (
    <Container className="py-10">
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>

      <div className="mt-8 flex flex-col gap-6">
        {(Object.keys(TOPIC_GROUPS) as Topic["group"][]).map((g) => (
          <section key={g}>
            <h2 className="mb-3 text-sm font-semibold text-ink-soft">{TOPIC_GROUPS[g][locale]}</h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{TOPICS.filter((x) => x.group === g).map(card)}</div>
          </section>
        ))}
      </div>

      {result && (
        <section id="verses" className="mt-12 scroll-mt-4" data-testid="topic-result">
          <div className="rounded-3xl bg-emerald-900 p-6 text-paper sm:p-8">
            <div className="flex flex-wrap items-center gap-4">
              <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-800 text-3xl text-gold-soft">{result.topic.icon}</span>
              <div>
                <h2 className="font-display text-3xl">{result.topic.label[locale]}</h2>
                <p className="text-emerald-100">{result.topic.blurb[locale]}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [t("verses"), num(result.verses.length)],
                [t("words"), num(result.words)],
                [t("meccan"), num(result.meccan)],
                [t("medinan"), num(result.medinan)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-emerald-800/70 p-3">
                  <dd className="font-display text-2xl tabular-nums text-gold-soft">{v}</dd>
                  <dt className="text-xs text-emerald-100">{k}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm text-emerald-100">
              {t("mostIn")}{" "}
              {result.topSurahs.map((s, i) => (
                <span key={s.surah}>
                  {i > 0 && " · "}
                  <Link href={verseHref(s.surah, 1)} className="text-paper underline decoration-gold-soft underline-offset-4">{name(s.surah)}</Link> <span className="tabular-nums">({num(s.count)})</span>
                </span>
              ))}
            </p>
            <p className="mt-3 text-xs leading-6 text-emerald-100/80">{t("how")}</p>
          </div>

          <ol className="mt-6 flex flex-col gap-4">
            {shown.map((v) => (
              <li key={v.key} className="rounded-3xl border border-line bg-paper p-5 transition-shadow hover:shadow-[0_18px_40px_-34px_rgba(8,38,28,0.7)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={verseHref(v.surah, v.ayah)} className="text-sm font-semibold text-emerald-800 hover:underline">{name(v.surah)} · {num(v.ayah)}</Link>
                  <span className="rounded-full bg-gold-50 px-2.5 py-0.5 text-xs text-ink-soft">{t("matched", { n: num(v.hits) })}</span>
                </div>
                <p className="quran mt-3 text-2xl leading-loose" lang="ar" dir="rtl">
                  {v.words.map((w, i) => (
                    <span key={i} className={w.hit ? "rounded-md bg-emerald-100 px-1 text-emerald-950" : undefined}>{w.text} </span>
                  ))}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={{ pathname: "/analysis", query: { surah: String(v.surah), from: String(v.ayah), to: String(v.ayah) } }} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-emerald-700" data-testid="analyze-verse">
                    {t("analyze")}
                  </Link>
                  <Link href={verseHref(v.surah, v.ayah)} className="rounded-full border border-line px-4 py-2 text-sm text-emerald-800 transition-colors hover:border-emerald-600">{t("open")}</Link>
                  <Link href={{ pathname: "/analysis", query: { surah: String(v.surah), from: String(Math.max(1, v.ayah - 2)), to: String(Math.min(surahs[v.surah - 1].verses, v.ayah + 2)) } }} className="rounded-full border border-line px-4 py-2 text-sm text-emerald-800 transition-colors hover:border-emerald-600">
                    {t("context")}
                  </Link>
                </div>
              </li>
            ))}
          </ol>

          {pages > 1 && (
            <nav aria-label={t("pages")} className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <Link
                  key={p}
                  href={{ pathname: "/topics", query: { t: result.topic.id, page: String(p) }, hash: "verses" }}
                  aria-current={p === page ? "page" : undefined}
                  className={`min-w-9 rounded-full px-3 py-1.5 text-center text-sm tabular-nums ${p === page ? "bg-emerald-800 text-paper" : "border border-line hover:border-emerald-600"}`}
                >
                  {num(p)}
                </Link>
              ))}
            </nav>
          )}
        </section>
      )}
    </Container>
  );
}
