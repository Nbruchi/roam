// Server only (reads POSTHOG_PROJECT_TOKEN, POSTHOG_HOST). Import only from `+api` files and other
// src/server modules. Server-side PostHog events for outcomes only the server knows (plan 15, step 10).
//
// Analytics must never stall or fail the app's own work: every send is bounded to SEND_TIMEOUT_MS
// and swallows its errors. Events use the Clerk user id, the same id the app identifies with, so
// server and app events join one person. Never send card data, tokens, or anything a guest typed.

import { PostHog } from "posthog-node";

const SEND_TIMEOUT_MS = 3000;
let client: PostHog | null | undefined;
let warned = false;

function posthog(): PostHog | null {
  if (client !== undefined) return client;
  const token = process.env.POSTHOG_PROJECT_TOKEN;
  const host = process.env.POSTHOG_HOST;
  if (!token || !host) {
    if (process.env.NODE_ENV !== "production" && !warned) {
      warned = true;
      const name = !token ? "POSTHOG_PROJECT_TOKEN" : "POSTHOG_HOST";
      console.warn(
        `${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`,
      );
    }
    client = null;
    return client;
  }
  // No batching: a short-lived request can end before a batch would be sent.
  client = new PostHog(token, { host, flushAt: 1, flushInterval: 0 });
  return client;
}

async function bounded(send: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([send(), new Promise<void>((resolve) => (timer = setTimeout(resolve, SEND_TIMEOUT_MS)))]);
  } catch (error) {
    console.warn("[analytics] send failed", (error as Error).message);
  } finally {
    clearTimeout(timer);
  }
}

export type AnalyticsProperties = Record<string, string | number | boolean | null | undefined>;

/** One server event for a signed-in guest. No user id, no event: never a shared anonymous id. */
export async function captureServer(userId: string | undefined, event: string, properties: AnalyticsProperties = {}) {
  const ph = posthog();
  if (!ph || !userId) return;
  await bounded(() => ph.captureImmediate({ distinctId: userId, event, properties: { ...properties, source: "server" } }));
}

/** An unexpected server error in a guest's flow, for PostHog error tracking. */
export async function captureServerException(error: unknown, userId: string | undefined, properties: AnalyticsProperties = {}) {
  const ph = posthog();
  if (!ph) return;
  await bounded(() =>
    ph.captureExceptionImmediate(error, {
      distinctId: userId,
      properties: { ...properties, source: "server" },
    }),
  );
}
