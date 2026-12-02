// Server only (reads STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET). Import only from `+api` files and
// other src/server modules. Uses fetch and Web Crypto so it runs on Node and on Workers alike.
// The API version is the one this SDK release pins.

import Stripe from "stripe";

let client: Stripe | undefined;

function env(name: "STRIPE_SECRET_KEY" | "STRIPE_WEBHOOK_SECRET"): string {
  // Static reads: Expo inlines env vars only when the name is written out.
  const value = name === "STRIPE_SECRET_KEY" ? process.env.STRIPE_SECRET_KEY : process.env.STRIPE_WEBHOOK_SECRET;
  if (!value) {
    console.error(`[booking] ${name} isn't set`);
    throw Response.json({ error: "Server misconfigured" }, { status: 500 });
  }
  return value;
}

export function stripe(): Stripe {
  client ??= new Stripe(env("STRIPE_SECRET_KEY"), {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 2,
  });
  return client;
}

/** Verifies the `Stripe-Signature` header against the raw body. Throws on a bad signature. */
export function verifyWebhook(rawBody: string, signature: string): Promise<Stripe.Event> {
  return stripe().webhooks.constructEventAsync(
    rawBody,
    signature,
    env("STRIPE_WEBHOOK_SECRET"),
    undefined,
    Stripe.createSubtleCryptoProvider(),
  );
}

/** A card decline or similar: Stripe's message is written for the customer and safe to show. */
export const isCardError = (error: unknown): error is Stripe.errors.StripeCardError =>
  (error as { type?: string })?.type === "StripeCardError";

export type { Stripe };
