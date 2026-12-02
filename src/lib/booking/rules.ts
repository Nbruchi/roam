// Plain TS, shared by the app and the API routes. Code-owned booking rules (plan 15).
// Dates are calendar days as "YYYY-MM-DD" strings, compared in UTC. No time of day crosses the wire.

export const MIN_NIGHTS = 1;
export const MAX_NIGHTS = 30;
export const MAX_DAYS_AHEAD = 365;
export const HOLD_MINUTES = 15;

export type StayRequestReason =
  | "invalid_dates"
  | "check_in_too_soon"
  | "check_in_too_far"
  | "too_few_nights"
  | "too_many_nights"
  | "invalid_guests"
  | "too_many_guests";

/** Guest-facing copy for each rule. */
export const STAY_REQUEST_COPY: Record<StayRequestReason, string> = {
  invalid_dates: "Pick a check-in and check-out date.",
  check_in_too_soon: "Check-in has to be tomorrow or later.",
  check_in_too_far: `Stays can be booked up to ${MAX_DAYS_AHEAD} days ahead.`,
  too_few_nights: `Stays are at least ${MIN_NIGHTS} night.`,
  too_many_nights: `Stays can be up to ${MAX_NIGHTS} nights.`,
  invalid_guests: "Pick how many guests are coming.",
  too_many_guests: "This stay doesn't fit that many guests.",
};

const DAY_MS = 86_400_000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2027-03-10" to a UTC day number, or undefined if it isn't a real calendar date. */
export function dayNumber(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const m = ISO_DAY.exec(value);
  if (!m) return undefined;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(ms);
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return undefined;
  return ms / DAY_MS;
}

/** A UTC day number back to "YYYY-MM-DD". */
export function isoDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Today as a UTC day number. */
export function todayDay(now = Date.now()): number {
  return Math.floor(now / DAY_MS);
}

export type ValidStayRequest = { checkIn: string; checkOut: string; nights: number; guests: number };

/** Checks dates and guests against the rules. `maxGuests` is the stay's own limit when known. */
export function validateStayRequest(
  input: { checkIn: unknown; checkOut: unknown; guests: unknown },
  maxGuests?: number,
  now = Date.now(),
): { ok: true; value: ValidStayRequest } | { ok: false; reason: StayRequestReason } {
  const inDay = dayNumber(input.checkIn);
  const outDay = dayNumber(input.checkOut);
  if (inDay === undefined || outDay === undefined) return { ok: false, reason: "invalid_dates" };
  const today = todayDay(now);
  if (inDay < today + 1) return { ok: false, reason: "check_in_too_soon" };
  if (inDay > today + MAX_DAYS_AHEAD) return { ok: false, reason: "check_in_too_far" };
  const nights = outDay - inDay;
  if (nights < MIN_NIGHTS) return { ok: false, reason: "too_few_nights" };
  if (nights > MAX_NIGHTS) return { ok: false, reason: "too_many_nights" };
  const guests = input.guests;
  if (typeof guests !== "number" || !Number.isInteger(guests) || guests < 1) return { ok: false, reason: "invalid_guests" };
  if (maxGuests !== undefined && guests > maxGuests) return { ok: false, reason: "too_many_guests" };
  return { ok: true, value: { checkIn: isoDay(inDay), checkOut: isoDay(outDay), nights, guests } };
}
