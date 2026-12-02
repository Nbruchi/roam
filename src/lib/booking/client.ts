// The booking API routes from the app. Plain TS: callers pass Clerk's getToken. Relative URLs reach
// the dev server in development (production needs an expo-router `origin`).

import type {
  AvailabilityResponse,
  BookingErrorBody,
  BookingErrorReason,
  BookingsResponse,
  CheckoutBody,
  CheckoutResponse,
  CheckoutStatusResponse,
  Quote,
  QuoteResponse,
  StayRequestBody,
} from "./api";
import { STAY_REQUEST_COPY, type StayRequestReason } from "./rules";

const TIMEOUT_MS = 15_000;
/** Pay talks to Stripe and the database several times; slow is normal, not a failure. */
const CHECKOUT_TIMEOUT_MS = 45_000;
/** How long to keep asking about a Pay tap whose response was lost. */
const RECOVERY_MS = 30_000;
type GetToken = () => Promise<string | null>;

export class BookingRouteError extends Error {
  /** 0: no response (offline or timed out). */
  status: number;
  reason?: BookingErrorReason;
  quote?: Quote;
  /** Stripe's own decline sentence, written for the customer. */
  stripeMessage?: string;
  /** No response in time. The request may still have worked on the server. */
  timedOut: boolean;

  constructor(status: number, body?: Partial<BookingErrorBody>, timedOut = false) {
    super(body?.error ?? (timedOut ? "Booking route timed out" : `Booking route failed (${status})`));
    this.name = "BookingRouteError";
    this.status = status;
    this.reason = body?.reason;
    this.quote = body?.quote;
    this.stripeMessage = body?.message;
    this.timedOut = timedOut;
  }
}

/** The server may have finished the payment; the app just doesn't know yet. Never show it as a failure. */
export const isUnknownOutcome = (error: unknown) =>
  error instanceof BookingRouteError && (error.status === 0 || error.reason === "in_progress");

/** Guest-facing copy for any booking error. */
export function bookingErrorCopy(error: unknown): string {
  if (!(error instanceof BookingRouteError)) return "Something went wrong. Check your connection and try again.";
  const reason = error.reason;
  if (reason && reason in STAY_REQUEST_COPY) return STAY_REQUEST_COPY[reason as StayRequestReason];
  switch (reason) {
    case "unavailable":
      return "Those dates were just booked. Pick other dates.";
    case "already_booked":
      return "You already booked these dates. You'll find the stay in Trips.";
    case "in_progress":
      return "We're still confirming your payment. Check Trips before you pay again.";
    case "price_changed":
      return "The price changed. Check the new total before you pay.";
    case "declined":
      return error.stripeMessage ?? "Your card was declined. Try another card.";
    case "stay_not_found":
      return "This stay isn't available anymore.";
    default:
      if (error.status !== 0) return "Booking isn't working right now. Try again in a moment.";
      return error.timedOut
        ? "This is taking longer than usual. Check your connection and try again."
        : "You're offline. Check your connection and try again.";
  }
}

async function call<T>(
  path: string,
  getToken: GetToken,
  init: { method: "GET" | "POST"; body?: unknown; signal?: AbortSignal; timeoutMs?: number },
): Promise<T> {
  const token = await getToken();
  if (!token) throw new BookingRouteError(401);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  init.signal?.addEventListener("abort", onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, init.timeoutMs ?? TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await fetch(path, {
        method: init.method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: controller.signal,
      });
    } catch (error) {
      if (init.signal?.aborted) throw error; // the caller stopped; not a failure
      throw new BookingRouteError(0, undefined, timedOut);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      json = undefined;
    }
    if (!res.ok) throw new BookingRouteError(res.status, json as Partial<BookingErrorBody> | undefined);
    return json as T;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", onAbort);
  }
}

export const fetchAvailability = (stay: string, getToken: GetToken, signal?: AbortSignal) =>
  call<AvailabilityResponse>(`/api/availability?stay=${encodeURIComponent(stay)}`, getToken, { method: "GET", signal });

export const fetchQuote = (body: StayRequestBody, getToken: GetToken, signal?: AbortSignal) =>
  call<QuoteResponse>("/api/quote", getToken, { method: "POST", body, signal });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const createCheckout = (body: CheckoutBody, getToken: GetToken, timeoutMs = CHECKOUT_TIMEOUT_MS) =>
  call<CheckoutResponse>("/api/checkout", getToken, { method: "POST", body, timeoutMs });

/**
 * Pay, and if the response is lost (offline, timed out, or the first request is still running),
 * ask again with the same attempt id: the server returns the checkout it already made instead of a
 * second hold. Throws the real error for a decline or conflict, or an `in_progress` error if the
 * result is still unknown after RECOVERY_MS.
 */
export async function checkoutWithRecovery(
  body: CheckoutBody,
  getToken: GetToken,
): Promise<CheckoutResponse & { recovered: boolean }> {
  try {
    return { ...(await createCheckout(body, getToken)), recovered: false };
  } catch (error) {
    if (!isUnknownOutcome(error)) throw error;
    console.warn("[booking] checkout response lost; asking again", (error as Error).message);
  }
  const until = Date.now() + RECOVERY_MS;
  while (Date.now() < until) {
    await sleep(2000);
    try {
      return { ...(await createCheckout(body, getToken, TIMEOUT_MS)), recovered: true };
    } catch (error) {
      if (!isUnknownOutcome(error)) throw error;
    }
  }
  throw new BookingRouteError(409, { error: "Checkout result unknown", reason: "in_progress" });
}

export const fetchCheckoutStatus = (checkoutId: string, getToken: GetToken) =>
  call<CheckoutStatusResponse>(`/api/checkout/${encodeURIComponent(checkoutId)}`, getToken, { method: "GET" });

export const fetchBookings = (getToken: GetToken, signal?: AbortSignal) =>
  call<BookingsResponse>("/api/bookings", getToken, { method: "GET", signal });

/** Polls the checkout until the server settles it, or gives up after `timeoutMs` (state stays "pending"). */
export async function waitForCheckout(checkoutId: string, getToken: GetToken, timeoutMs = 30_000): Promise<CheckoutStatusResponse> {
  const until = Date.now() + timeoutMs;
  let last: CheckoutStatusResponse = { state: "pending" };
  while (Date.now() < until) {
    try {
      last = await fetchCheckoutStatus(checkoutId, getToken);
      if (last.state !== "pending") return last;
    } catch (error) {
      console.warn("[booking] status check failed", (error as Error).message);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return last;
}
