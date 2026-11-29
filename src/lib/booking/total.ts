// Plain TS. Money is parsed in code, never generated.

/** The design's total has no dates behind it yet, so it is always a 3-night sample. */
export const SAMPLE_NIGHTS = 3;

/** nights × price + cleaning fee + service fee (a percent of the nightly subtotal), in whole dollars. */
export function sampleTotal(pricePerNight: number, cleaningFee: number, serviceFeePercent: number, nights = SAMPLE_NIGHTS) {
  const nightly = nights * pricePerNight;
  return nightly + cleaningFee + Math.round((nightly * serviceFeePercent) / 100);
}

/** "15:00" to "3:00 PM". Anything that isn't HH:mm is returned as stored. */
export function formatTime(value: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m) return value;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
