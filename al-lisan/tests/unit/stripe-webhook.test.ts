import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { handleStripeEvent, type BillingStore } from "@/lib/billing/webhook";

/** In-memory BillingStore mirroring the semantics of lib/billing/store.ts. */
function fakeStore() {
  const events = new Set<string>();
  const subs = new Map<string, Parameters<BillingStore["upsertSubscription"]>[0]>();
  const payments = new Map<string, Parameters<BillingStore["upsertPayment"]>[0]>();
  const store: BillingStore = {
    async markEventProcessed(id) {
      if (events.has(id)) return false;
      events.add(id);
      return true;
    },
    async upsertSubscription(row) {
      subs.set(row.id, row);
    },
    async upsertPayment(row) {
      payments.set(row.id, row);
    },
    async userIdForCustomer(c) {
      return c === "cus_1" ? "user-1" : null;
    },
    async planIdForPrice(p) {
      return p === "price_scholar_m" ? "scholar" : null;
    },
  };
  return { store, subs, payments };
}

const subscription = (over: Partial<Stripe.Subscription> = {}) =>
  ({
    id: "sub_1",
    object: "subscription",
    customer: "cus_1",
    status: "active",
    cancel_at_period_end: false,
    metadata: {},
    items: { data: [{ price: { id: "price_scholar_m", recurring: { interval: "month" } }, current_period_end: 1_800_000_000 }] },
    ...over,
  }) as unknown as Stripe.Subscription;

const event = (id: string, type: string, object: unknown) => ({ id, type, data: { object } }) as unknown as Stripe.Event;
const noFetch = async () => {
  throw new Error("not expected");
};

describe("Stripe webhook handling", () => {
  it("records a subscription mapped to user and plan via customer and price", async () => {
    const { store, subs } = fakeStore();
    expect(await handleStripeEvent(event("evt_1", "customer.subscription.updated", subscription()), store, noFetch)).toBe("processed");
    expect(subs.get("sub_1")).toEqual({
      id: "sub_1",
      user_id: "user-1",
      plan_id: "scholar",
      status: "active",
      billing_interval: "month",
      cancel_at_period_end: false,
      current_period_end: new Date(1_800_000_000 * 1000).toISOString(),
    });
  });

  it("is idempotent: a replayed event id is not processed twice", async () => {
    const { store } = fakeStore();
    const e = event("evt_dup", "customer.subscription.created", subscription());
    expect(await handleStripeEvent(e, store, noFetch)).toBe("processed");
    expect(await handleStripeEvent(e, store, noFetch)).toBe("duplicate");
  });

  it("checkout.session.completed fetches the subscription from Stripe (never trusts the session)", async () => {
    const { store, subs } = fakeStore();
    const session = { mode: "subscription", subscription: "sub_9" };
    const r = await handleStripeEvent(event("evt_2", "checkout.session.completed", session), store, async (id) =>
      subscription({
        id,
        metadata: { user_id: "user-9", plan_id: "researcher" },
        // price not mapped to a plan -> falls back to checkout metadata
        items: { data: [{ price: { id: "price_unmapped", recurring: { interval: "year" } }, current_period_end: 1 }] },
      } as unknown as Partial<Stripe.Subscription>),
    );
    expect(r).toBe("processed");
    expect(subs.get("sub_9")?.user_id).toBe("user-9");
    expect(subs.get("sub_9")?.plan_id).toBe("researcher");
  });

  it("a plan change in the Billing Portal follows the new price, not stale checkout metadata", async () => {
    const { store, subs } = fakeStore();
    const changed = subscription({ metadata: { user_id: "user-1", plan_id: "researcher" } });
    await handleStripeEvent(event("evt_chg", "customer.subscription.updated", changed), store, noFetch);
    expect(subs.get("sub_1")?.plan_id).toBe("scholar");
  });

  it("records failed invoice payments", async () => {
    const { store, payments } = fakeStore();
    const inv = {
      id: "in_1",
      customer: "cus_1",
      amount_paid: 0,
      amount_due: 1999,
      currency: "usd",
      hosted_invoice_url: null,
      invoice_pdf: null,
      parent: { subscription_details: { subscription: "sub_1" } },
    };
    await handleStripeEvent(event("evt_3", "invoice.payment_failed", inv), store, noFetch);
    expect(payments.get("in_1")).toMatchObject({ user_id: "user-1", subscription_id: "sub_1", amount_cents: 1999, status: "failed" });
  });

  it("refuses to record a subscription it cannot map to a user", async () => {
    const { store } = fakeStore();
    await expect(
      handleStripeEvent(event("evt_4", "customer.subscription.updated", subscription({ customer: "cus_unknown" })), store, noFetch),
    ).rejects.toThrow(/No user/);
  });

  it("ignores unrelated events", async () => {
    const { store } = fakeStore();
    expect(await handleStripeEvent(event("evt_5", "customer.created", {}), store, noFetch)).toBe("ignored");
  });
});

describe("Stripe signature verification (as used by /api/stripe/webhook)", () => {
  const stripe = new Stripe("sk_test_dummy_not_a_real_key");
  const secret = "whsec_test_secret";
  const payload = JSON.stringify({ id: "evt_sig", object: "event", type: "customer.created", data: { object: {} } });

  it("accepts a correctly signed payload", () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(stripe.webhooks.constructEvent(payload, header, secret).id).toBe("evt_sig");
  });
  it("rejects a tampered payload or wrong secret", () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(() => stripe.webhooks.constructEvent(payload.replace("evt_sig", "evt_x"), header, secret)).toThrow();
    expect(() => stripe.webhooks.constructEvent(payload, header, "whsec_other")).toThrow();
  });
});
