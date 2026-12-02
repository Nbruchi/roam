// POST /api/checkout. Called only from the PaymentSheet's confirm handler when the guest taps Pay.
// Checks the Clerk session, re-prices, holds the nights, and creates + confirms a manual-capture
// PaymentIntent from the ConfirmationToken. Body: `CheckoutBody`. Response: `{ checkoutId, clientSecret }`,
// or `{ error, reason }`: 409 unavailable / price_changed (with the new quote), 402 declined, 422 rule.

import type { CheckoutResponse } from "@/lib/booking/api";
import { requireSession } from "@/server/auth";
import { createCheckout } from "@/server/booking/checkout";
import { readJson } from "@/server/booking/stay";

export async function POST(request: Request) {
  const userId = await requireSession(request);
  const body: CheckoutResponse = await createCheckout(userId, await readJson(request));
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
