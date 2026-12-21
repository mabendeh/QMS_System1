import type Stripe from "stripe";
import type { PlanId } from "./plans";

/**
 * Stripe webhook handling, kept free of Next.js so it can be unit-tested with a fake store.
 * Signature verification happens in the route (constructEvent) before this is called.
 */
export interface BillingStore {
  /** Returns false if the event was already processed (idempotency). */
  markEventProcessed(id: string, type: string): Promise<boolean>;
  upsertSubscription(row: {
    id: string;
    user_id: string;
    plan_id: PlanId;
    status: string;
    billing_interval: "month" | "year" | null;
    cancel_at_period_end: boolean;
    current_period_end: string | null;
  }): Promise<void>;
  upsertPayment(row: {
    id: string;
    user_id: string | null;
    subscription_id: string | null;
    amount_cents: number;
    currency: string;
    status: string;
    hosted_invoice_url: string | null;
    invoice_pdf: string | null;
  }): Promise<void>;
  userIdForCustomer(customerId: string): Promise<string | null>;
  planIdForPrice(priceId: string): Promise<PlanId | null>;
}

const toIso = (unix?: number | null) => (unix ? new Date(unix * 1000).toISOString() : null);

export async function subscriptionToRow(sub: Stripe.Subscription, store: BillingStore) {
  const item = sub.items.data[0];
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = (sub.metadata?.user_id as string | undefined) || (await store.userIdForCustomer(customerId));
  if (!userId) throw new Error(`No user for Stripe customer ${customerId}`);
  // The subscribed price is authoritative (plan changes in the Billing Portal keep the old
  // checkout metadata); metadata is only a fallback for prices not mapped to a plan.
  const planId =
    (item?.price?.id ? await store.planIdForPrice(item.price.id) : null) || (sub.metadata?.plan_id as PlanId | undefined);
  if (!planId) throw new Error(`Cannot map subscription ${sub.id} to a plan`);
  return {
    id: sub.id,
    user_id: userId,
    plan_id: planId,
    status: sub.status,
    billing_interval: (item?.price?.recurring?.interval as "month" | "year" | undefined) ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
    current_period_end: toIso(item?.current_period_end),
  };
}

export async function handleStripeEvent(
  event: Stripe.Event,
  store: BillingStore,
  fetchSubscription: (id: string) => Promise<Stripe.Subscription>,
): Promise<"processed" | "duplicate" | "ignored"> {
  if (!(await store.markEventProcessed(event.id, event.type))) return "duplicate";

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription" || !session.subscription) return "ignored";
      const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
      await store.upsertSubscription(await subscriptionToRow(await fetchSubscription(subId), store));
      return "processed";
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await store.upsertSubscription(await subscriptionToRow(event.data.object, store));
      return "processed";
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const inv = event.data.object;
      const customerId = typeof inv.customer === "string" ? inv.customer : (inv.customer?.id ?? null);
      const subRef = inv.parent?.subscription_details?.subscription ?? null;
      await store.upsertPayment({
        id: inv.id!,
        user_id: customerId ? await store.userIdForCustomer(customerId) : null,
        subscription_id: typeof subRef === "string" ? subRef : (subRef?.id ?? null),
        amount_cents: event.type === "invoice.paid" ? inv.amount_paid : inv.amount_due,
        currency: inv.currency,
        status: event.type === "invoice.paid" ? "paid" : "failed",
        hosted_invoice_url: inv.hosted_invoice_url ?? null,
        invoice_pdf: inv.invoice_pdf ?? null,
      });
      // Subscription status (e.g. past_due) arrives separately via customer.subscription.updated;
      // entitlements.ts applies the grace period.
      return "processed";
    }
    default:
      return "ignored";
  }
}
