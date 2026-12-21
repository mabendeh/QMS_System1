import { getTranslations, setRequestLocale } from "next-intl/server";
import { ManageBillingButton } from "@/components/billing/BillingButtons";
import { Card, Container, Notice } from "@/components/ui";
import { Link, redirect } from "@/i18n/navigation";
import { getUserPlan } from "@/lib/billing/entitlements";
import { formatNumber, verseHref } from "@/lib/format";
import { getSurahs } from "@/lib/quran/data";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";

export default async function Dashboard({ params }: PageProps<"/[locale]/dashboard">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/auth/login", locale });
  const t = await getTranslations("dashboard");
  const tc = await getTranslations("common");
  const supabase = (await getSupabase())!;
  const plan = await getUserPlan(user!.id);
  const surahs = await getSurahs();

  const [{ data: bookmarks }, { data: notes }, { data: billing }, { data: quizzes }] = await Promise.all([
    supabase.from("bookmarks").select("id,surah,ayah,word_position,created_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("notes").select("id,surah,ayah,kind,body,created_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("billing_customers").select("user_id").maybeSingle(),
    supabase.from("quiz_results").select("id,score,total,details,created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  const tl = await getTranslations("learn");
  const aiUsed = await aiMessagesLast24h(user!.id);

  const name = (n: number) => (locale === "ar" ? surahs[n - 1].nameAr : surahs[n - 1].transliteration);

  return (
    <Container className="py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
        <form action={`/api/auth/signout?locale=${locale}`} method="post">
          <button className="text-sm text-ink-soft underline underline-offset-4">{tc("nav.signOut")}</button>
        </form>
      </div>
      <p className="text-sm text-ink-soft" dir="ltr">{user!.email}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-ink-soft">{t("plan")}</p>
          <p className="font-display mt-1 text-2xl text-emerald-900">{plan.name[locale]}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/pricing" className="text-sm text-emerald-700 underline underline-offset-4">{tc("upgrade")}</Link>
            {billing ? <ManageBillingButton /> : null}
          </div>
        </Card>
        <Card>
          <p className="text-sm text-ink-soft">{t("aiUsage")}</p>
          <p className="mt-1 text-2xl tabular-nums">
            {formatNumber(locale, aiUsed ?? 0)} / {formatNumber(locale, plan.entitlements.aiMessagesPerDay)}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-ink-soft">{t("language")}</p>
          <p className="mt-1 text-2xl">{locale === "ar" ? "العربية" : "English"}</p>
          <p className="mt-1 text-xs text-ink-soft">{t("languageSaved")}</p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-xl text-emerald-900">{t("bookmarks")}</h2>
          {bookmarks?.length ? (
            <ul className="mt-3 divide-y divide-line/70">
              {bookmarks.map((b) => (
                <li key={b.id} className="py-2">
                  <Link href={verseHref(b.surah, b.ayah, b.word_position ?? undefined)} className="text-emerald-700 underline underline-offset-4">
                    {name(b.surah)} <span dir="ltr">{b.surah}:{b.ayah}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3"><Notice tone="lock">{t("noBookmarks")}</Notice></div>
          )}
        </Card>
        <Card>
          <h2 className="font-display text-xl text-emerald-900">{t("notes")}</h2>
          {notes?.length ? (
            <ul className="mt-3 divide-y divide-line/70">
              {notes.map((n) => (
                <li key={n.id} className="py-3">
                  {n.surah ? (
                    <Link href={verseHref(n.surah, n.ayah!)} className="text-xs text-emerald-700 underline underline-offset-4">
                      {name(n.surah)} <span dir="ltr">{n.surah}:{n.ayah}</span>
                    </Link>
                  ) : null}
                  <p className="mt-1 whitespace-pre-wrap">{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3"><Notice tone="lock">{t("noNotes")}</Notice></div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-display text-xl text-emerald-900">{tl("recent")}</h2>
          {quizzes?.length ? (
            <ul className="mt-3 flex flex-wrap gap-2" data-testid="quiz-results">
              {quizzes.map((q) => {
                const surah = Number((q.details as { surah?: number } | null)?.surah);
                const label = surah >= 1 && surah <= 114 ? name(surah) : tl("title");
                return (
                  <li key={q.id} className="rounded-full border border-line bg-ivory px-3 py-1 text-sm">
                    {tl("resultLine", { surah: label, score: formatNumber(locale, q.score), total: formatNumber(locale, q.total) })}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-soft">
              {tl("noResults")}{" "}
              <Link href="/learn" className="text-emerald-700 underline underline-offset-4">{tl("title")}</Link>
            </p>
          )}
        </Card>
      </div>
    </Container>
  );
}
