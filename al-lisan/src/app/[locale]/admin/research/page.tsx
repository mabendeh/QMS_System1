import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Container, inputClass, Notice } from "@/components/ui";
import { Link, redirect } from "@/i18n/navigation";
import { toArabicDigits } from "@/lib/quran/arabic";
import { getSurahs, getVerses } from "@/lib/quran/data";
import { TYPE_COLOR, TYPE_LABEL, VERSE_TYPES } from "@/lib/quran/verse-type-meta";
import { getSurahStudy } from "@/lib/quran/verse-types";
import { mergeReview, type SectionRow, type VerseDecision } from "@/lib/research/merge";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";
import { decideVerse, saveSections } from "../actions";

/**
 * Research review: an editor checks the explorer's computed proposals for one surah, saves a
 * reviewed division into passages, and approves, corrects or rejects the kind of each verse.
 * Only approved decisions reach readers; every decision is logged with what it replaced.
 */
export default async function ResearchReviewPage({ params, searchParams }: PageProps<"/[locale]/admin/research">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("review");
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/auth/login", locale });
  const supabase = (await getSupabase())!;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user!.id).single();
  if (me?.role !== "admin" && me?.role !== "editor") {
    return <Container className="py-16"><Notice tone="warn">{t("forbidden")}</Notice></Container>;
  }

  const sp = await searchParams;
  const surahs = await getSurahs();
  const s = Math.min(Math.max(Number(Array.isArray(sp.s) ? sp.s[0] : sp.s) || 91, 1), 114);
  const meta = surahs[s - 1];
  const n = (x: number) => (locale === "ar" ? toArabicDigits(x) : String(x));
  const [computed, verses, sectionsRes, decisionsRes, logRes] = await Promise.all([
    getSurahStudy(s),
    getVerses(s),
    supabase.from("surah_sections").select("from_ayah,to_ayah,kind,title_ar,title_en,note,version").eq("surah", s).eq("status", "approved"),
    supabase.from("verse_classifications").select("ayah,status,primary_kind,secondary_kinds,note").eq("surah", s),
    supabase.from("research_review_log").select("id,entity,ayah,action,created_at").eq("surah", s).order("created_at", { ascending: false }).limit(30),
  ]);
  const decisions = (decisionsRes.data ?? []) as VerseDecision[];
  const reviewed = mergeReview(computed, (sectionsRes.data ?? []) as SectionRow[], decisions);
  const decisionOf = new Map(decisions.map((d) => [d.ayah, d]));
  const kinds = VERSE_TYPES;
  const rows = [...reviewed.segments, ...Array.from({ length: 3 }, () => null)];

  return (
    <Container className="py-10">
      <p className="text-sm"><Link href="/admin" className="text-emerald-700 underline underline-offset-4">{t("back")}</Link></p>
      <h1 className="mt-2 font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm text-ink-soft">{t("surah")}
          <select name="s" defaultValue={s} className={inputClass}>
            {surahs.map((x) => <option key={x.number} value={x.number}>{x.number}. {locale === "ar" ? x.nameAr : x.transliteration} ({x.verses})</option>)}
          </select>
        </label>
        <button className={buttonClass}>{t("open")}</button>
        <Link href={{ pathname: "/study", query: { s: String(s) } }} className="text-sm text-emerald-700 underline underline-offset-4">{t("viewPublic")}</Link>
      </form>

      <section className="paper mt-8 p-5 sm:p-6">
        <h2 className="font-display text-2xl text-emerald-900">{t("sectionsTitle", { s: locale === "ar" ? meta.nameAr : meta.transliteration })}</h2>
        <p className="mt-1 text-sm text-ink-soft">{reviewed.sectionsVersion ? t("sectionsCurrent", { v: n(reviewed.sectionsVersion) }) : t("sectionsComputed")}</p>
        <p className="mt-1 text-xs text-ink-soft">{t("sectionsHelp", { v: n(meta.verses) })}</p>
        <form action={saveSections} className="mt-4 space-y-2">
          <input type="hidden" name="surah" value={s} />
          <input type="hidden" name="verses" value={meta.verses} />
          <div className="hidden grid-cols-[70px_70px_170px_1fr_1fr] gap-2 text-xs text-ink-soft md:grid">
            <span>{t("from")}</span><span>{t("to")}</span><span>{t("kind")}</span><span>{t("titleAr")}</span><span>{t("titleEn")}</span>
          </div>
          {rows.map((g, i) => (
            <div key={i} className={`grid grid-cols-2 gap-2 rounded-xl p-2 md:grid-cols-[70px_70px_170px_1fr_1fr] ${g?.reviewed ? "bg-emerald-50" : g ? "bg-ivory" : ""}`}>
              <input name="from" type="number" min={1} max={meta.verses} defaultValue={g?.from ?? ""} aria-label={t("from")} className={inputClass} dir="ltr" />
              <input name="to" type="number" min={1} max={meta.verses} defaultValue={g?.to ?? ""} aria-label={t("to")} className={inputClass} dir="ltr" />
              <select name="kind" defaultValue={g?.type ?? "general"} aria-label={t("kind")} className={`${inputClass} col-span-2 md:col-span-1`}>
                {kinds.map((k) => <option key={k} value={k}>{TYPE_LABEL[k][locale]}</option>)}
              </select>
              <input name="title_ar" defaultValue={g?.title?.ar ?? ""} placeholder={t("titleAr")} className={`${inputClass} col-span-2 md:col-span-1`} lang="ar" dir="rtl" />
              <input name="title_en" defaultValue={g?.title?.en ?? ""} placeholder={t("titleEn")} className={`${inputClass} col-span-2 md:col-span-1`} lang="en" dir="ltr" />
            </div>
          ))}
          <button className={buttonClass}>{t("saveSections")}</button>
        </form>
      </section>

      <section className="paper mt-8 p-5 sm:p-6">
        <h2 className="font-display text-2xl text-emerald-900">{t("versesTitle")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t("versesHelp")}</p>
        <ol className="mt-4 space-y-3">
          {verses.map((v, i) => {
            const c = computed.verses[i];
            const d = decisionOf.get(v.ayah);
            const current = reviewed.verses[i];
            return (
              <li key={v.ayah} className={`rounded-2xl border p-3 ${d?.status === "approved" ? "border-emerald-600 bg-emerald-50/50" : d?.status === "rejected" ? "border-danger/40" : "border-line"}`}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-sm font-semibold tabular-nums">{n(v.ayah)}</span>
                  <span className="quran line-clamp-1 flex-1 text-lg" lang="ar">{v.text}</span>
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {t("computed")}: <span style={{ color: TYPE_COLOR[c.type] }}>{TYPE_LABEL[c.type][locale]}</span>
                  {c.secondary.length ? ` + ${c.secondary.map((k) => TYPE_LABEL[k][locale]).join("، ")}` : ""} · {t("words")}: <span lang="ar">{c.triggers.join("، ") || "—"}</span>
                  {d ? <> · <strong>{t(`status.${d.status}`)}</strong></> : <> · {t("status.none")}</>}
                </p>
                <form action={decideVerse} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="surah" value={s} />
                  <input type="hidden" name="ayah" value={v.ayah} />
                  <select name="primary_kind" defaultValue={current.type} aria-label={t("kind")} className="rounded-full border border-line bg-paper px-3 py-1.5">
                    {kinds.map((k) => <option key={k} value={k}>{TYPE_LABEL[k][locale]}</option>)}
                  </select>
                  <details className="relative">
                    <summary className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-xs">{t("secondary")}</summary>
                    <div className="absolute z-10 mt-1 grid w-56 gap-1 rounded-xl border border-line bg-paper p-2 shadow">
                      {kinds.filter((k) => k !== "general").map((k) => (
                        <label key={k} className="flex items-center gap-2 text-xs"><input type="checkbox" name="secondary" value={k} defaultChecked={current.secondary.includes(k)} /> {TYPE_LABEL[k][locale]}</label>
                      ))}
                    </div>
                  </details>
                  <input name="note" defaultValue={d?.note ?? ""} placeholder={t("note")} className="min-w-40 flex-1 rounded-full border border-line bg-paper px-3 py-1.5 text-xs" />
                  <button name="status" value="approved" className="rounded-full bg-emerald-800 px-3 py-1.5 text-xs text-paper">{t("approve")}</button>
                  <button name="status" value="rejected" className="rounded-full border border-danger/40 px-3 py-1.5 text-xs text-danger">{t("reject")}</button>
                  {d ? <button name="status" value="clear" className="rounded-full border border-line px-3 py-1.5 text-xs">{t("clear")}</button> : null}
                </form>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="paper mt-8 p-5 sm:p-6">
        <h2 className="font-display text-2xl text-emerald-900">{t("log")}</h2>
        {logRes.data?.length ? (
          <ul className="mt-3 divide-y divide-line/70 text-sm" dir="ltr">
            {logRes.data.map((l) => <li key={l.id} className="py-2"><code>{l.action}</code>{l.ayah ? ` ${s}:${l.ayah}` : ""} · {new Date(l.created_at).toISOString().slice(0, 16).replace("T", " ")}</li>)}
          </ul>
        ) : <p className="mt-3 text-sm text-ink-soft">{t("noLog")}</p>}
      </section>
    </Container>
  );
}
