// Server only. The one place a booking row is written. Idempotent: the checkout route, the Stripe
// webhook, and the status route all call it, in any order, any number of times. It always re-reads
// the PaymentIntent from Stripe instead of trusting an event snapshot.
//
// requires_capture → insert booking ("capturing"; the exclusion constraint decides) → capture.
//   Nights taken → cancel the PaymentIntent (the hold is released, nothing is charged).
// succeeded       → booking "confirmed".
// canceled / requires_payment_method → booking "cancelled", checkout "failed".

import { isOverlap, sql, withRetry, withTransaction } from "./db";
import { stripe, type Stripe } from "./stripe";

type CheckoutRow = {
  id: string;
  status: string;
  payment_intent_id: string | null;
  total_cents: number;
  currency: string;
};

export type FulfillOutcome = "confirmed" | "capturing" | "conflict" | "failed" | "pending" | "ignored";

const LIVE_CHECKOUT = new Set(["open", "paid"]);

async function cancelIntent(id: string) {
  try {
    await stripe().paymentIntents.cancel(id, {}, { idempotencyKey: `cancel-${id}` });
  } catch (error) {
    // Already canceled or captured: nothing left to release.
    console.warn("[booking] cancel skipped", id, (error as Error).message);
  }
}

async function setCheckout(id: string, status: string, onlyFrom: string[]) {
  await withRetry(() => sql()`update checkouts set status = ${status} where id = ${id} and status = any(${onlyFrom})`);
}

async function confirmBooking(pi: Stripe.PaymentIntent, checkoutId: string): Promise<FulfillOutcome> {
  const rows = await withRetry(
    () => sql()`
      update bookings set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now())
      where payment_intent_id = ${pi.id} and status in ('capturing', 'confirmed')
      returning id`,
  );
  await setCheckout(checkoutId, "paid", ["open", "paid"]);
  if (rows.length === 0) console.error("[booking] PaymentIntent succeeded with no live booking", pi.id);
  return rows.length ? "confirmed" : "failed";
}

export async function fulfillPayment(paymentIntentId: string): Promise<FulfillOutcome> {
  const pi = await stripe().paymentIntents.retrieve(paymentIntentId);
  const checkoutId = pi.metadata?.checkoutId;
  if (!checkoutId) return "ignored"; // not a Roam booking payment

  const [checkout] = (await withRetry(
    () => sql()`select id, status, payment_intent_id, total_cents, currency from checkouts where id = ${checkoutId}`,
  )) as CheckoutRow[];
  if (!checkout) {
    console.error("[booking] PaymentIntent points at a missing checkout", pi.id);
    return "ignored";
  }
  if (checkout.payment_intent_id && checkout.payment_intent_id !== pi.id) {
    console.error("[booking] PaymentIntent doesn't match its checkout", pi.id);
    return "ignored";
  }
  if (pi.amount !== checkout.total_cents || pi.currency !== checkout.currency) {
    console.error("[booking] PaymentIntent amount doesn't match its checkout", pi.id);
    if (pi.status === "requires_capture") await cancelIntent(pi.id);
    await setCheckout(checkout.id, "failed", ["open"]);
    return "failed";
  }

  switch (pi.status) {
    case "requires_capture": {
      if (!LIVE_CHECKOUT.has(checkout.status)) {
        // Superseded, expired, or already failed: release the hold.
        await cancelIntent(pi.id);
        return "failed";
      }
      try {
        await withTransaction(async (client) => {
          await client.query(
            `insert into bookings (checkout_id, user_id, stay_slug, stay_title, check_in, check_out, guests, total_cents, currency, payment_intent_id, status)
             select id, user_id, stay_slug, stay_title, check_in, check_out, guests, total_cents, currency, $2, 'capturing'
             from checkouts where id = $1
             on conflict (payment_intent_id) do nothing`,
            [checkout.id, pi.id],
          );
          await client.query(`update checkouts set status = 'paid', payment_intent_id = $2 where id = $1`, [checkout.id, pi.id]);
        });
      } catch (error) {
        if (!isOverlap(error)) throw error;
        await setCheckout(checkout.id, "conflict", ["open", "paid"]);
        await cancelIntent(pi.id);
        return "conflict";
      }

      const [booking] = (await withRetry(
        () => sql()`select status from bookings where payment_intent_id = ${pi.id}`,
      )) as { status: string }[];
      if (booking?.status !== "capturing") return booking?.status === "confirmed" ? "confirmed" : "failed";

      let captured: Stripe.PaymentIntent;
      try {
        captured = await stripe().paymentIntents.capture(pi.id, {}, { idempotencyKey: `capture-${pi.id}` });
      } catch (error) {
        console.error("[booking] capture failed", pi.id, (error as Error).message);
        await withRetry(() => sql()`update bookings set status = 'cancelled' where payment_intent_id = ${pi.id} and status = 'capturing'`);
        await setCheckout(checkout.id, "failed", ["open", "paid"]);
        await cancelIntent(pi.id);
        return "failed";
      }
      return captured.status === "succeeded" ? confirmBooking(captured, checkout.id) : "capturing";
    }

    case "succeeded":
      return confirmBooking(pi, checkout.id);

    case "canceled":
    case "requires_payment_method":
      await withRetry(() => sql()`update bookings set status = 'cancelled' where payment_intent_id = ${pi.id} and status = 'capturing'`);
      await setCheckout(checkout.id, "failed", ["open"]);
      return "failed";

    default:
      // requires_action (3-D Secure), processing, requires_confirmation: wait for the next event.
      return "pending";
  }
}
