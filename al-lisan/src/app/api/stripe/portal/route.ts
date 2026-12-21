import { z } from "zod";
import { fail, json, parseBody, requireUser } from "@/lib/api";
import { getStripe } from "@/lib/billing/stripe";
import { getServiceSupabase } from "@/lib/supabase/server";

const Body = z.object({ locale: z.enum(["ar", "en"]) });

/** Opens the Stripe Customer Portal (cancel, change plan, payment methods, invoices). */
export async function POST(req: Request) {
  const stripe = getStripe();
  const db = getServiceSupabase();
  if (!stripe || !db) return fail(503, "billing_not_configured");
  const auth = await requireUser(req, 10);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const { data } = await db.from("billing_customers").select("stripe_customer_id").eq("user_id", auth.user.id).maybeSingle();
  if (!data) return fail(404, "no_billing_account");
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const session = await stripe.billingPortal.sessions.create({
    customer: data.stripe_customer_id,
    locale: body.data.locale,
    return_url: `${origin}/${body.data.locale}/dashboard`,
  });
  return json({ url: session.url });
}
