import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Card, Container, inputClass, Notice } from "@/components/ui";
import { Link, redirect } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { getCurrentUser, getServiceSupabase, getSupabase } from "@/lib/supabase/server";
import { addPassage, setPassageStatus, updatePlan } from "./actions";
import { CATEGORIES, CONCEPTS, WORKS } from "@/lib/shahrour/library";

export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("admin");
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/auth/login", locale });
  const supabase = (await getSupabase())!;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user!.id).single();
  if (me?.role !== "admin") {
    return (
      <Container className="py-16">
        <Notice tone="warn">{t("forbidden")}</Notice>
      </Container>
    );
  }

  const db = getServiceSupabase();
  const tp = await getTranslations("adminPassages");
  const tr = await getTranslations("review");
  const [users, subs, ai, plans, activity, passages] = await Promise.all([
    db?.from("profiles").select("id", { count: "exact", head: true }),
    db?.from("subscriptions").select("id", { count: "exact", head: true }).in("status", ["active", "trialing", "past_due"]),
    aiMessagesLast24h(null),
    supabase.from("plans").select("*").order("sort_order"),
    supabase.from("admin_activity").select("id,action,target,created_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("library_passages").select("id,work_id,page,quotation,summary,verses,verification,created_at").order("created_at", { ascending: false }).limit(50),
  ]);

  const stats = [
    { label: t("users"), value: users?.count ?? 0 },
    { label: t("subscribers"), value: subs?.count ?? 0 },
    { label: t("aiToday"), value: ai },
  ];

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-sm text-ink-soft">{s.label}</p>
            <p className="mt-1 text-3xl tabular-nums">{formatNumber(locale, s.value)}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <h2 className="font-display text-xl text-emerald-900">{t("plans")}</h2>
        <div className="mt-4 space-y-4">
          {(plans.data ?? []).map((p) => (
            <form key={p.id} action={updatePlan} className="grid items-end gap-3 rounded-xl border border-line p-4 md:grid-cols-6">
              <input type="hidden" name="id" value={p.id} />
              <div>
                <p className="text-xs text-ink-soft">{t("planName")}</p>
                <p className="font-medium">{locale === "ar" ? p.name_ar : p.name_en}</p>
              </div>
              <label className="text-xs text-ink-soft">{t("monthlyPrice")}
                <input name="price_monthly_usd" type="number" step="0.01" defaultValue={p.price_monthly_usd} className={inputClass} dir="ltr" />
              </label>
              <label className="text-xs text-ink-soft">{t("yearlyPrice")}
                <input name="price_yearly_usd" type="number" step="0.01" defaultValue={p.price_yearly_usd} className={inputClass} dir="ltr" />
              </label>
              <label className="text-xs text-ink-soft">{t("aiLimit")}
                <input name="ai_per_day" type="number" defaultValue={(p.entitlements as { aiMessagesPerDay?: number })?.aiMessagesPerDay ?? 0} className={inputClass} dir="ltr" />
              </label>
              <label className="text-xs text-ink-soft">{t("stripeMonthly")}
                <input name="stripe_price_monthly" defaultValue={p.stripe_price_monthly ?? ""} className={inputClass} dir="ltr" />
              </label>
              <label className="text-xs text-ink-soft">{t("stripeYearly")}
                <input name="stripe_price_yearly" defaultValue={p.stripe_price_yearly ?? ""} className={inputClass} dir="ltr" />
              </label>
              <div className="md:col-span-6">
                <button className={buttonClass}>{t("savePlan")}</button>
              </div>
            </form>
          ))}
        </div>
      </Card>

      <p className="mt-6"><Link href="/admin/research" className={buttonClass}>{tr("linkFromAdmin")} →</Link></p>

      <Card className="mt-6" id="passages">
        <h2 className="font-display text-xl text-emerald-900">{tp("title")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{tp("lead")}</p>
        <form action={addPassage} className="mt-4 grid gap-3 md:grid-cols-4">
          <label className="text-xs text-ink-soft md:col-span-2">{tp("work")}
            <select name="work_id" required className={inputClass}>
              {WORKS.map((w) => <option key={w.id} value={w.id}>{w.title[locale]} ({w.year})</option>)}
            </select>
          </label>
          <label className="text-xs text-ink-soft">{tp("edition")}<input name="edition" className={inputClass} /></label>
          <label className="text-xs text-ink-soft">{tp("page")}<input name="page" required className={inputClass} dir="ltr" /></label>
          <label className="text-xs text-ink-soft">{tp("publisher")}<input name="publisher" className={inputClass} /></label>
          <label className="text-xs text-ink-soft">{tp("year")}<input name="publication_year" className={inputClass} dir="ltr" /></label>
          <label className="text-xs text-ink-soft md:col-span-2">{tp("chapter")}<input name="chapter" className={inputClass} /></label>
          <label className="text-xs text-ink-soft md:col-span-2">{tp("verses")}<input name="verses" required placeholder="33:40, 15:87" className={inputClass} dir="ltr" /></label>
          <label className="text-xs text-ink-soft">{tp("concept")}
            <select name="concept_id" className={inputClass}>
              <option value="">—</option>
              {CONCEPTS.map((c) => <option key={c.id} value={c.id}>{c.term[locale]}</option>)}
            </select>
          </label>
          <label className="text-xs text-ink-soft">{tp("category")}
            <select name="category" required className={inputClass}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs text-ink-soft md:col-span-4">{tp("quotation")}<textarea name="quotation" maxLength={1200} rows={3} className={inputClass} /></label>
          <label className="text-xs text-ink-soft md:col-span-4">{tp("summary")}<textarea name="summary" required minLength={10} rows={3} className={inputClass} /></label>
          <div className="md:col-span-4"><button className={buttonClass}>{tp("add")}</button></div>
        </form>
        {passages.data?.length ? (
          <ul className="mt-6 divide-y divide-line/70 text-sm">
            {passages.data.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="rounded-full bg-parchment px-2 py-0.5 text-xs">{tp(`status.${p.verification}`)}</span>
                <span className="min-w-0 flex-1">
                  {WORKS.find((w) => w.id === p.work_id)?.title[locale] ?? p.work_id}، {tp("pageShort", { p: p.page })} · <span dir="ltr">{(p.verses as string[]).join(", ")}</span>
                  <span className="block truncate text-xs text-ink-soft">{p.quotation ?? p.summary}</span>
                </span>
                {p.verification === "unverified" ? (
                  <form action={setPassageStatus} className="flex gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <button name="status" value="verified" className="rounded-full bg-emerald-800 px-3 py-1 text-xs text-paper">{tp("verify")}</button>
                    <button name="status" value="rejected" className="rounded-full border border-line px-3 py-1 text-xs">{tp("reject")}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink-soft">{tp("empty")}</p>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="font-display text-xl text-emerald-900">{t("audit")}</h2>
        {activity.data?.length ? (
          <ul className="mt-3 divide-y divide-line/70 text-sm" dir="ltr">
            {activity.data.map((a) => (
              <li key={a.id} className="py-2">
                <code>{a.action}</code> {a.target} · {new Date(a.created_at).toISOString()}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">{t("noActivity")}</p>
        )}
      </Card>
    </Container>
  );
}
