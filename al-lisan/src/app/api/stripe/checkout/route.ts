import { z } from "zod";
import { fail, json, parseBody, requireUser } from "@/lib/api";
import { getPlans } from "@/lib/billing/entitlements";
import { getStripe } from "@/lib/billing/stripe";
import { getServiceSupabase } from "@/lib/supabase/server";

const Body = z.object({
  plan: z.enum(["researcher", "scholar"]),
  interval: z.enum(["month", "year"]),
  locale: z.enum(["ar", "en"]),
});

/** Creates a Stripe Checkout session for a subscription. Access is granted only by the webhook. */
export async function POST(req: Request) {
  const stripe = getStripe();
  const db = getServiceSupabase();
  if (!stripe || !db) return fail(503, "billing_not_configured");
  const auth = await requireUser(req, 10);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { plan: planId, interval, locale } = body.data;

  const plan = (await getPlans()).find((p) => p.id === planId);
  const price = interval === "month" ? plan?.stripePriceMonthly : plan?.stripePriceYearly;
  if (!plan || !price) return fail(503, "price_not_configured");

  // One Stripe customer per user.
  let customerId: string | undefined;
  const { data: existing } = await db.from("billing_customers").select("stripe_customer_id").eq("user_id", auth.user.id).maybeSingle();
  if (existing) customerId = existing.stripe_customer_id;
  else {
    const customer = await stripe.customers.create({
      email: auth.user.email ?? undefined,
      metadata: { user_id: auth.user.id },
      preferred_locales: [locale],
    });
    customerId = customer.id;
    await db.from("billing_customers").insert({ user_id: auth.user.id, stripe_customer_id: customerId });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: auth.user.id,
    line_items: [{ price, quantity: 1 }],
    locale,
    allow_promotion_codes: true,
    metadata: { user_id: auth.user.id, plan_id: planId },
    subscription_data: { metadata: { user_id: auth.user.id, plan_id: planId } },
    success_url: `${origin}/${locale}/pricing?checkout=success`,
    cancel_url: `${origin}/${locale}/pricing?checkout=cancelled`,
  });
  return json({ url: session.url });
}
