// Server only. `createCheckout` runs when the guest taps Pay in the PaymentSheet: it re-prices,
// places a short hold, then creates and confirms a manual-capture PaymentIntent from the sheet's
// ConfirmationToken. It answers as soon as Stripe authorizes; the booking is written right after
// the response (and again, idempotently, by the webhook and the status poll).
// `checkoutState` answers the app's poll and reconciles with Stripe.
//
// Each Pay tap carries an `attemptId`. If the app lost the response and sends the same attempt
// again, it gets the same checkout back instead of a second hold that would collide with the first.

import { deferTask } from "expo-server";

import type { CheckoutResponse, CheckoutState, CheckoutStatusResponse } from "@/lib/booking/api";
import { HOLD_MINUTES } from "@/lib/booking/rules";
import { captureServer, captureServerException } from "@/server/analytics";

import { failIfTaken, takenBy } from "./availability";
import { sql, sqlState, withRetry, withTransaction } from "./db";
import { fulfillPayment } from "./fulfill";
import { buildQuote, fail, readStayRequest } from "./stay";
import { isCardError, stripe, type Stripe } from "./stripe";

const TOKEN = /^ctoken_[A-Za-z0-9]{8,}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** stripe-node prefixes messages with "[req_…]"; guests see only Stripe's sentence. */
const guestMessage = (message: string | undefined) => (message ?? "Your card was declined.").replace(/^\[req_\w+\]\s*/, "");

/** Runs after the response is sent. Falls back to a detached promise where the runtime can't defer. */
function afterResponse(task: () => Promise<unknown>) {
  const run = () =>
    task().catch((error) => console.error("[booking] after-response task failed", (error as Error).message));
  try {
    deferTask(run);
  } catch {
    void run();
  }
}

type AttemptRow = { id: string; status: string; payment_intent_id: string | null; stay_slug: string };

/** The same Pay tap again: answer from what the first request did, without re-pricing or a new hold. */
async function replayAttempt(row: AttemptRow, userId: string): Promise<CheckoutResponse> {
  const replayed = (outcome: "returned" | "in_progress" | "declined" | "conflict" | "error") =>
    afterResponse(() => captureServer(userId, "checkout_replayed", { stay_id: row.stay_slug, outcome }));
  if (row.status === "conflict") {
    replayed("conflict");
    fail(409, "unavailable");
  }
  if (!row.payment_intent_id) {
    if (row.status === "open") {
      replayed("in_progress");
      fail(409, "in_progress"); // the first request is still talking to Stripe
    }
    replayed("error");
    fail(502, "payment_error");
  }
  const pi = await stripe().paymentIntents.retrieve(row.payment_intent_id);
  if (row.status === "failed" && (pi.status === "requires_payment_method" || pi.status === "canceled")) {
    replayed("declined");
    fail(402, "declined", { message: guestMessage(pi.last_payment_error?.message) });
  }
  if (!pi.client_secret) fail(502, "payment_error");
  replayed("returned");
  return { checkoutId: row.id, clientSecret: pi.client_secret };
}

export async function createCheckout(userId: string, body: Record<string, unknown>): Promise<CheckoutResponse> {
  const token = typeof body.confirmationTokenId === "string" && TOKEN.test(body.confirmationTokenId) ? body.confirmationTokenId : undefined;
  const attemptId = typeof body.attemptId === "string" && UUID.test(body.attemptId) ? body.attemptId.toLowerCase() : undefined;
  const expected = body.expectedTotalCents;
  if (!token || !attemptId || typeof expected !== "number" || !Number.isInteger(expected)) fail(400, "invalid_body");

  const [seen] = (await withRetry(
    () => sql()`select id, status, payment_intent_id, stay_slug from checkouts where user_id = ${userId} and attempt_id = ${attemptId}`,
  )) as AttemptRow[];
  if (seen) return replayAttempt(seen, userId);

  const { stay, request } = await readStayRequest(body);
  const quote = buildQuote(stay, request);
  if (quote.totalCents !== expected) fail(409, "price_changed", { quote });

  let created: { checkoutId: string; superseded: string[] };
  try {
    created = await withTransaction(async (client) => {
      // One checkout at a time per stay, so two guests can't both pass the overlap check.
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [stay.slug]);
      await client.query(
        `update checkouts set status = 'expired' where stay_slug = $1 and status = 'open' and expires_at <= now()`,
        [stay.slug],
      );
      const old = await client.query(
        `update checkouts set status = 'superseded' where user_id = $1 and status = 'open' returning payment_intent_id`,
        [userId],
      );
      failIfTaken(await takenBy(stay.slug, request.checkIn, request.checkOut, userId, client));
      const inserted = await client.query(
        `insert into checkouts (user_id, attempt_id, stay_slug, stay_title, check_in, check_out, guests,
           price_per_night_cents, cleaning_fee_cents, service_fee_cents, total_cents, currency, expires_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'usd', now() + make_interval(mins => $12))
         returning id`,
        [userId, attemptId, stay.slug, stay.title, request.checkIn, request.checkOut, request.guests,
          quote.pricePerNightCents, quote.cleaningFeeCents, quote.serviceFeeCents, quote.totalCents, HOLD_MINUTES],
      );
      return {
        checkoutId: inserted.rows[0].id as string,
        superseded: old.rows.map((r) => r.payment_intent_id as string | null).filter((id): id is string => !!id),
      };
    });
  } catch (error) {
    // The same attempt arrived twice at once: the other request owns it.
    if (sqlState(error) === "23505") fail(409, "in_progress");
    throw error;
  }
  const { checkoutId, superseded } = created;

  // Release holds from the guest's earlier, abandoned attempts.
  if (superseded.length) {
    afterResponse(() =>
      Promise.all(superseded.map((id) => stripe().paymentIntents.cancel(id, {}, { idempotencyKey: `cancel-${id}` }).catch(() => undefined))),
    );
  }

  let pi: Stripe.PaymentIntent;
  try {
    pi = await stripe().paymentIntents.create(
      {
        amount: quote.totalCents,
        currency: "usd",
        capture_method: "manual",
        automatic_payment_methods: { enabled: true },
        confirmation_token: token,
        confirm: true,
        description: `Roam stay: ${stay.title}, ${request.checkIn} to ${request.checkOut}`,
        metadata: { checkoutId, userId, staySlug: stay.slug },
      },
      { idempotencyKey: `checkout-${checkoutId}` },
    );
  } catch (error) {
    const piId = isCardError(error) ? error.payment_intent?.id : undefined;
    await withRetry(
      () => sql()`update checkouts set status = 'failed', payment_intent_id = coalesce(payment_intent_id, ${piId ?? null})
                  where id = ${checkoutId} and status = 'open'`,
    );
    if (isCardError(error)) {
      const declineCode = error.decline_code ?? error.code ?? "card_error";
      afterResponse(() => captureServer(userId, "checkout_declined", { stay_id: stay.slug, decline_code: declineCode }));
      fail(402, "declined", { message: guestMessage(error.message) });
    }
    console.error("[booking] PaymentIntent create failed", (error as Error).message);
    afterResponse(() => captureServerException(error, userId, { stay_id: stay.slug, step: "payment_intent_create" }));
    fail(502, "payment_error");
  }

  await withRetry(
    () => sql()`update checkouts set payment_intent_id = ${pi.id} where id = ${checkoutId} and payment_intent_id is null`,
  );

  if (pi.status === "requires_payment_method") {
    await withRetry(() => sql()`update checkouts set status = 'failed' where id = ${checkoutId} and status = 'open'`);
    const declineCode = pi.last_payment_error?.decline_code ?? pi.last_payment_error?.code ?? "card_error";
    afterResponse(() => captureServer(userId, "checkout_declined", { stay_id: stay.slug, decline_code: declineCode }));
    fail(402, "declined", { message: guestMessage(pi.last_payment_error?.message) });
  }
  afterResponse(() =>
    captureServer(userId, "checkout_hold_placed", {
      stay_id: stay.slug,
      nights: request.nights,
      guests: request.guests,
      total_cents: quote.totalCents,
      currency: quote.currency,
      payment_status: pi.status,
    }),
  );
  // Authorized (no 3-D Secure): write the booking and capture right after answering. A conflict
  // cancels the hold and reaches the app through its status poll.
  if (pi.status === "requires_capture") afterResponse(() => fulfillPayment(pi.id, "checkout"));

  if (!pi.client_secret) fail(502, "payment_error");
  return { checkoutId, clientSecret: pi.client_secret };
}

type StatusRow = { status: string; payment_intent_id: string | null; booking_id: string | null; booking_status: string | null };

const toState = (row: StatusRow): CheckoutState => {
  if (row.booking_status === "confirmed") return "confirmed";
  if (row.status === "conflict") return "conflict";
  if (["failed", "expired", "superseded"].includes(row.status) || row.booking_status === "cancelled") return "failed";
  return "pending";
};

async function readStatus(checkoutId: string, userId: string): Promise<StatusRow | undefined> {
  const rows = await withRetry(
    () => sql()`
      select c.status, c.payment_intent_id, b.id as booking_id, b.status as booking_status
      from checkouts c left join bookings b on b.checkout_id = c.id
      where c.id = ${checkoutId} and c.user_id = ${userId}`,
  );
  return rows[0] as StatusRow | undefined;
}

/** The checkout's state for its owner. Runs `fulfillPayment` if the webhook hasn't landed yet. */
export async function checkoutState(checkoutId: string, userId: string): Promise<CheckoutStatusResponse> {
  let row = await readStatus(checkoutId, userId);
  if (!row) fail(404, "not_found");
  if (toState(row) === "pending" && row.payment_intent_id) {
    await fulfillPayment(row.payment_intent_id, "status_poll").catch((error) => {
      console.error("[booking] reconcile failed", (error as Error).message);
      return captureServerException(error, userId, { step: "status_poll" });
    });
    row = (await readStatus(checkoutId, userId)) ?? row;
  }
  const state = toState(row);
  return state === "confirmed" && row.booking_id ? { state, bookingId: row.booking_id } : { state };
}
