import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toArabicDigits } from "@/lib/quran/arabic";
import { getSurahs } from "@/lib/quran/data";
import { getPromises, PROMISE_KINDS, PROMISE_LABEL, qualitiesOf, type PromiseKind, type PromiseVerse } from "@/lib/quran/promises";

type Props = PageProps<"/[locale]/promises">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "promises" });
  return { title: t("title"), description: t("lead") };
}

const KIND_ICON: Record<PromiseKind, string> = { binding: "⚖", promise: "✦", sunna: "∞", condition: "⇢", company: "◎", love: "♥", unloved: "⊘" };

/** Divine laws and promises: every verse found by its exact wording, the matched words highlighted. /promises?k=condition */
export default async function PromisesPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("promises");
  const sp = await searchParams;
  const k = (Array.isArray(sp.k) ? sp.k[0] : sp.k) ?? "";
  const kind = (PROMISE_KINDS as readonly string[]).includes(k) ? (k as PromiseKind) : null;
  const all = await getPromises();
  const surahs = await getSurahs();
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const sname = (s: number) => (locale === "ar" ? surahs[s - 1].nameAr : surahs[s - 1].transliteration);
  const example = all.find((v) => v.key === "30:47");
  const of = (kk: PromiseKind) => all.filter((v) => v.kinds.includes(kk));

  const card = (v: PromiseVerse) => (
    <li key={v.key} className="rounded-2xl border border-line bg-paper p-4 transition-shadow hover:shadow-[0_14px_30px_-26px_rgba(8,38,28,0.7)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={{ pathname: "/study", query: { s: String(v.surah), a: String(v.ayah) } }} className="text-sm font-semibold text-emerald-800 hover:underline">{sname(v.surah)} · {n(v.ayah)}</Link>
        <span className="flex flex-wrap gap-1">{v.kinds.map((x) => <span key={x} className="rounded-full bg-gold-50 px-2 py-0.5 text-[11px] ring-1 ring-gold-soft">{PROMISE_LABEL[x][locale]}</span>)}</span>
      </div>
      <p className="quran mt-2 text-xl leading-[2.1]" lang="ar">
        {v.words.map((w, i) => <span key={i} className={v.marked.includes(i) ? "rounded-md bg-emerald-100 px-1 text-emerald-950" : undefined}>{w} </span>)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <Link href={{ pathname: "/study", query: { s: String(v.surah), a: String(v.ayah) } }} className="rounded-full bg-emerald-800 px-3 py-1.5 text-paper">{t("study")}</Link>
        <Link href={`/study?s=${v.surah}&a=${v.ayah}#verse-tafsir`} className="rounded-full border border-line px-3 py-1.5 text-emerald-800 hover:border-emerald-600">{t("commentators")}</Link>
      </div>
    </li>
  );

  const qualities = (kk: "company" | "love" | "unloved") => (
    <ul className="grid gap-3 md:grid-cols-2">
      {qualitiesOf(all, kk).map((q) => (
        <li key={q.shown} className="rounded-2xl border border-line bg-paper p-4">
          <p className="flex items-baseline justify-between gap-2">
            <span className="quran text-2xl text-emerald-900" lang="ar">{q.shown}</span>
            <span className="text-sm tabular-nums text-ink-soft">{t("times", { n: n(q.keys.length) })}</span>
          </p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            {q.keys.map((key) => {
              const [s, a] = key.split(":").map(Number);
              return <Link key={key} href={{ pathname: "/study", query: { s: String(s), a: String(a) } }} className="rounded-full border border-line px-2.5 py-0.5 text-xs hover:border-emerald-600">{sname(s)} {n(a)}</Link>;
            })}
          </p>
        </li>
      ))}
    </ul>
  );

  const shown = kind ? [kind] : PROMISE_KINDS;
  return (
    <Container className="py-10">
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>

      <section className="mt-6 grid gap-3 rounded-3xl bg-emerald-900 p-6 text-paper sm:grid-cols-[1fr_auto] sm:items-center">
        {/* The example verse, verbatim from the text, its promise highlighted. */}
        <p className="quran text-xl leading-[2.1] sm:text-2xl" lang="ar">
          {example?.words.map((w, i) => <span key={i} className={example.marked.includes(i) ? "text-gold-soft" : undefined}>{w} </span>)}
        </p>
        <Link href={{ pathname: "/study", query: { s: "30", a: "47" } }} className="justify-self-start rounded-full border border-emerald-700 px-4 py-2 text-sm">{t("example")}</Link>
      </section>

      <nav aria-label={t("kinds")} className="mt-6 flex flex-wrap gap-2">
        <Link href="/promises" aria-current={!kind ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm ${!kind ? "bg-emerald-900 text-ivory" : "border border-line bg-paper hover:border-gold-soft"}`}>{t("all")} <span className="tabular-nums opacity-70">{n(all.length)}</span></Link>
        {PROMISE_KINDS.map((x) => (
          <Link key={x} href={{ pathname: "/promises", query: { k: x } }} aria-current={kind === x ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm ${kind === x ? "bg-emerald-900 text-ivory" : "border border-line bg-paper hover:border-gold-soft"}`}>
            <span aria-hidden className="me-1 text-gold">{KIND_ICON[x]}</span>{PROMISE_LABEL[x][locale]} <span className="tabular-nums opacity-70">{n(of(x).length)}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-8 space-y-10" data-testid="promises">
        {shown.map((x) => (
          <section key={x} id={x}>
            <h2 className="flex flex-wrap items-baseline gap-3 font-display text-3xl text-emerald-950">
              <span aria-hidden className="text-gold">{KIND_ICON[x]}</span>{PROMISE_LABEL[x][locale]}
              <span className="text-base font-sans text-ink-soft" lang="ar">{PROMISE_LABEL[x].hint[locale]}</span>
            </h2>
            <p className="mt-1 text-sm text-ink-soft">{t(`explain.${x}`)}</p>
            <div className="mt-4">
              {x === "company" || x === "love" || x === "unloved" ? (
                qualities(x)
              ) : (
                <ul className="grid gap-3 lg:grid-cols-2">{(kind ? of(x) : of(x).slice(0, 6)).map(card)}</ul>
              )}
              {!kind && x !== "company" && x !== "love" && x !== "unloved" && of(x).length > 6 ? (
                <Link href={{ pathname: "/promises", query: { k: x } }} className="mt-3 inline-block text-sm text-emerald-700 underline underline-offset-4">{t("seeAll", { n: n(of(x).length) })}</Link>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-12 rounded-3xl border border-gold-soft bg-gold-50/50 p-6 text-sm leading-7">
        <h2 className="font-display text-xl text-emerald-900">{t("methodTitle")}</h2>
        <ul className="mt-2 list-disc space-y-1 ps-5">
          <li>{t("method1")}</li>
          <li>{t("method2")}</li>
          <li>{t("method3")}</li>
        </ul>
      </section>
    </Container>
  );
}
