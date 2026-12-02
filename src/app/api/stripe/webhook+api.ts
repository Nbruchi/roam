// POST /api/stripe/webhook. The one API route without a Clerk session: Stripe calls it, and the
// `Stripe-Signature` header over the raw body is the authentication. Each event id is handled once;
// PaymentIntent events run the idempotent `fulfillPayment`, which re-reads the PaymentIntent.
// Dev: `stripe listen --forward-to http://localhost:8081/api/stripe/webhook`.

import { sql } from "@/server/booking/db";
import { captureServerException } from "@/server/analytics";
import { fulfillPayment } from "@/server/booking/fulfill";
import { verifyWebhook } from "@/server/booking/stripe";

const PAYMENT_EVENTS = new Set([
  "payment_intent.amount_capturable_updated",
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "payment_intent.canceled",
]);

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 400 });
  const rawBody = await request.text();

  let event;
  try {
    event = await verifyWebhook(rawBody, signature);
  } catch (error) {
    if (error instanceof Response) throw error;
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (!PAYMENT_EVENTS.has(event.type)) return Response.json({ received: true });

  const first = await sql()`insert into stripe_events (id, type) values (${event.id}, ${event.type}) on conflict do nothing returning id`;
  if (first.length === 0) return Response.json({ received: true, duplicate: true });

  try {
    const paymentIntent = event.data.object as { id: string };
    await fulfillPayment(paymentIntent.id, "webhook");
  } catch (error) {
    // Forget the event so Stripe's retry runs it again.
    await sql()`delete from stripe_events where id = ${event.id}`.catch(() => undefined);
    console.error("[booking] webhook handling failed", event.type, (error as Error).message);
    const userId = (event.data.object as { metadata?: { userId?: string } }).metadata?.userId;
    await captureServerException(error, userId, { step: "webhook", stripe_event: event.type });
    return Response.json({ error: "Handler failed" }, { status: 500 });
  }
  return Response.json({ received: true });
}
