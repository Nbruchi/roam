// Plain TS. Request and response shapes of the booking API routes (plan 15), shared by the app and
// the server. Money is integer cents; dates are "YYYY-MM-DD".

import type { StayRequestReason } from "./rules";

export type Quote = {
  stay: string;
  stayTitle: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  currency: "usd";
  pricePerNightCents: number;
  nightlySubtotalCents: number;
  cleaningFeeCents: number;
  serviceFeePercent: number;
  serviceFeeCents: number;
  totalCents: number;
};

export type StayRequestBody = { stay: string; checkIn: string; checkOut: string; guests: number };
/** `attemptId`: one UUID per Pay tap, so a retried request after a lost response finds the same checkout. */
export type CheckoutBody = StayRequestBody & { expectedTotalCents: number; confirmationTokenId: string; attemptId: string };

export type DateRange = { start: string; end: string };
export type AvailabilityResponse = { unavailable: DateRange[] };
export type QuoteResponse = { quote: Quote };
export type CheckoutResponse = { checkoutId: string; clientSecret: string };

/** What the app shows while it waits: the booking is written by the server, never by the app. */
export type CheckoutState = "pending" | "confirmed" | "conflict" | "failed";
export type CheckoutStatusResponse = { state: CheckoutState; bookingId?: string };

export type BookingSummary = {
  id: string;
  stay: string;
  stayTitle: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  totalCents: number;
  currency: string;
  status: "capturing" | "confirmed";
};
export type BookingsResponse = { bookings: BookingSummary[] };

export type BookingErrorReason =
  | StayRequestReason
  | "invalid_body"
  | "stay_not_found"
  | "unavailable"
  | "already_booked"
  | "in_progress"
  | "price_changed"
  | "declined"
  | "payment_error";

/** Error bodies: `{ error, reason }`, plus the new quote for `price_changed` and Stripe's text for `declined`. */
export type BookingErrorBody = { error: string; reason: BookingErrorReason; quote?: Quote; message?: string };
