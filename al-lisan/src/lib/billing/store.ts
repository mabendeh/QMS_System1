import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BillingStore } from "./webhook";
import { DEFAULT_PLANS, type PlanId } from "./plans";

export function supabaseBillingStore(db: SupabaseClient): BillingStore {
  return {
    async markEventProcessed(id, type) {
      const { error } = await db.from("stripe_events").insert({ id, type });
      if (!error) return true;
      if (error.code === "23505") return false; // unique violation → already processed
      throw error;
    },
    async upsertSubscription(row) {
      const { error } = await db.from("subscriptions").upsert({ ...row, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    async upsertPayment(row) {
      const { error } = await db.from("payments").upsert(row);
      if (error) throw error;
    },
    async userIdForCustomer(customerId) {
      const { data } = await db.from("billing_customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
      return data?.user_id ?? null;
    },
    async planIdForPrice(priceId) {
      if (!/^price_[A-Za-z0-9]+$/.test(priceId)) return null;
      const envPlan = DEFAULT_PLANS.find((p) => p.stripePriceMonthly === priceId || p.stripePriceYearly === priceId);
      const { data } = await db
        .from("plans")
        .select("id")
        .or(`stripe_price_monthly.eq.${priceId},stripe_price_yearly.eq.${priceId}`)
        .maybeSingle();
      return (data?.id as PlanId | undefined) ?? envPlan?.id ?? null;
    },
  };
}
