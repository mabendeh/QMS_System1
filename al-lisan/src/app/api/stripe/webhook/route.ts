import { fail, json } from "@/lib/api";
import { supabaseBillingStore } from "@/lib/billing/store";
import { getStripe } from "@/lib/billing/stripe";
import { handleStripeEvent } from "@/lib/billing/webhook";
import { getServiceSupabase } from "@/lib/supabase/server";

/** Stripe webhook: signature-verified, idempotent, writes with the service role. */
export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const db = getServiceSupabase();
  if (!stripe || !secret || !db) return fail(503, "billing_not_configured");

  const signature = req.headers.get("stripe-signature");
  if (!signature) return fail(400, "missing_signature");
  const payload = await req.text(); // raw body is required for signature verification

  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return fail(400, "invalid_signature");
  }

  try {
    const result = await handleStripeEvent(event, supabaseBillingStore(db), (id) => stripe.subscriptions.retrieve(id));
    return json({ received: true, result });
  } catch (err) {
    console.error("stripe webhook failed", event.type, err);
    // Undo the idempotency marker so Stripe's retry can process the event again.
    await db.from("stripe_events").delete().eq("id", event.id);
    return fail(500, "processing_failed");
  }
}
