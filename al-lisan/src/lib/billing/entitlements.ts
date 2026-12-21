import "server-only";
import { getServiceSupabase } from "@/lib/supabase/server";
import { DEFAULT_PLANS, FREE_PLAN, type Plan, type PlanId } from "./plans";

/** Subscription statuses that grant paid access. past_due keeps access during the grace period. */
const ACTIVE = new Set(["active", "trialing"]);
export const GRACE_PERIOD_DAYS = 7;

export type SubscriptionRow = {
  plan_id: PlanId;
  status: string;
  current_period_end: string | null;
  updated_at?: string | null;
};

/** Pure decision function (unit-tested): which plan does this subscription grant right now? */
export function effectivePlanId(
  sub: SubscriptionRow | null,
  now = new Date(),
): PlanId {
  if (!sub) return "explorer";
  if (ACTIVE.has(sub.status)) return sub.plan_id;
  if (sub.status === "past_due" && sub.current_period_end) {
    const graceEnd =
      new Date(sub.current_period_end).getTime() + GRACE_PERIOD_DAYS * 864e5;
    if (now.getTime() <= graceEnd) return sub.plan_id;
  }
  if (sub.status === "canceled" && sub.current_period_end) {
    // Cancelled at period end: access continues until the paid period ends.
    if (now.getTime() <= new Date(sub.current_period_end).getTime())
      return sub.plan_id;
  }
  return "explorer";
}

export async function getPlans(): Promise<Plan[]> {
  const db = getServiceSupabase();
  if (!db) return DEFAULT_PLANS;
  const { data, error } = await db
    .from("plans")
    .select(
      "id,name_ar,name_en,price_monthly_usd,price_yearly_usd,stripe_price_monthly,stripe_price_yearly,entitlements,active",
    )
    .eq("active", true)
    .order("sort_order");
  if (error || !data?.length) return DEFAULT_PLANS;
  return data.map((p) => {
    const fallback = DEFAULT_PLANS.find((d) => d.id === p.id);
    return {
      id: p.id as PlanId,
      name: { ar: p.name_ar, en: p.name_en },
      priceMonthlyUsd: Number(p.price_monthly_usd),
      priceYearlyUsd: Number(p.price_yearly_usd),
      // Admin-set Stripe price IDs win; otherwise fall back to the STRIPE_PRICE_* env vars.
      stripePriceMonthly:
        p.stripe_price_monthly || fallback?.stripePriceMonthly || null,
      stripePriceYearly:
        p.stripe_price_yearly || fallback?.stripePriceYearly || null,
      entitlements: {
        ...FREE_PLAN.entitlements,
        ...(p.entitlements as object),
      },
    };
  });
}

/** Server-side source of truth for what a user may do. Never trust the client for this. */
export async function getUserPlan(
  userId: string | null | undefined,
): Promise<Plan> {
  const plans = await getPlans();
  const find = (id: PlanId) => plans.find((p) => p.id === id) ?? FREE_PLAN;
  if (!userId) return find("explorer");
  const db = getServiceSupabase();
  if (!db) return find("explorer");
  const { data } = await db
    .from("subscriptions")
    .select("plan_id,status,current_period_end,updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return find(effectivePlanId((data as SubscriptionRow | null) ?? null));
}
