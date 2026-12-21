import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, Card, Container, inputClass, Notice } from "@/components/ui";
import { redirect } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { getCurrentUser, getServiceSupabase, getSupabase } from "@/lib/supabase/server";
import { updatePlan } from "./actions";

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
  const [users, subs, ai, plans, activity] = await Promise.all([
    db?.from("profiles").select("id", { count: "exact", head: true }),
    db?.from("subscriptions").select("id", { count: "exact", head: true }).in("status", ["active", "trialing", "past_due"]),
    aiMessagesLast24h(null),
    supabase.from("plans").select("*").order("sort_order"),
    supabase.from("admin_activity").select("id,action,target,created_at").order("created_at", { ascending: false }).limit(20),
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
