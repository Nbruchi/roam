// Plain TS. Money is parsed in code, never generated.
// The server's `priceStay` is the price that gets charged; the app uses the same function only to display it.

/** The stay screen's total has no dates behind it, so it is always a 3-night sample. */
export const SAMPLE_NIGHTS = 3;

export type StayPrice = {
  nights: number;
  pricePerNightCents: number;
  nightlySubtotalCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  totalCents: number;
};

/**
 * nights × price + cleaning fee + service fee (a percent of the nightly subtotal, rounded to the cent).
 * Sanity stores whole dollars; everything here is integer cents.
 */
export function priceStay(input: {
  pricePerNight: number;
  cleaningFee: number;
  serviceFeePercent: number;
  nights: number;
}): StayPrice {
  const pricePerNightCents = Math.round(input.pricePerNight * 100);
  const cleaningFeeCents = Math.round(input.cleaningFee * 100);
  const nightlySubtotalCents = input.nights * pricePerNightCents;
  const serviceFeeCents = Math.round((nightlySubtotalCents * input.serviceFeePercent) / 100);
  return {
    nights: input.nights,
    pricePerNightCents,
    nightlySubtotalCents,
    cleaningFeeCents,
    serviceFeeCents,
    totalCents: nightlySubtotalCents + cleaningFeeCents + serviceFeeCents,
  };
}

/** The stay screen's sample total, in whole dollars. */
export function sampleTotal(pricePerNight: number, cleaningFee: number, serviceFeePercent: number, nights = SAMPLE_NIGHTS) {
  return Math.round(priceStay({ pricePerNight, cleaningFee, serviceFeePercent, nights }).totalCents / 100);
}

/** 38600 to "$386", 38650 to "$386.50". */
export function formatCents(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** "15:00" to "3:00 PM". Anything that isn't HH:mm is returned as stored. */
export function formatTime(value: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m) return value;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
