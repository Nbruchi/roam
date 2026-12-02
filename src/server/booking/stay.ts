// Server only. The stay's bookable facts and Roam's service fee, read from Sanity's live API (not the
// CDN) so a price edit applies to the next checkout at once. Also parses request bodies.

import type { Quote } from "@/lib/booking/api";
import { validateStayRequest, type ValidStayRequest } from "@/lib/booking/rules";
import { priceStay } from "@/lib/booking/total";
import { sanityQuery } from "@/lib/sanity/fetch";

export type BookableStay = {
  slug: string;
  title: string;
  pricePerNight: number;
  cleaningFee: number;
  maxGuests: number;
  serviceFeePercent: number;
};

const BOOKABLE_STAY_QUERY = `{
  "stay": *[_type == "property" && slug.current == $slug && !(_id in path("drafts.**"))][0]{
    "slug": slug.current, title, pricePerNight, cleaningFee, maxGuests
  },
  "settings": *[_id == "bookingSettings"][0]{serviceFeePercent}
}`;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isMoney = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Throws a `{ error, reason }` JSON Response, which Expo returns as is. */
export function fail(status: number, reason: string, extra: Record<string, unknown> = {}): never {
  throw Response.json({ error: reason.replaceAll("_", " "), reason, ...extra }, { status });
}

export const parseSlug = (value: unknown): string | undefined =>
  typeof value === "string" && value.length <= 96 && SLUG.test(value) ? value : undefined;

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // fall through
  }
  fail(400, "invalid_body");
}

/** The stay, or a 404. A missing price or settings document is a content error (500). */
export async function loadBookableStay(slug: string): Promise<BookableStay> {
  let data: { stay: Partial<BookableStay> | null; settings: { serviceFeePercent?: unknown } | null };
  try {
    data = await sanityQuery(BOOKABLE_STAY_QUERY, { slug }, undefined, { cdn: false });
  } catch (error) {
    console.error("[booking] Sanity read failed", (error as Error).message);
    throw Response.json({ error: "Stay details are unavailable" }, { status: 502 });
  }
  if (!data.stay) fail(404, "stay_not_found");
  const { title, pricePerNight, cleaningFee, maxGuests } = data.stay;
  const serviceFeePercent = data.settings?.serviceFeePercent;
  if (typeof title !== "string" || !isMoney(pricePerNight) || pricePerNight <= 0 || !isMoney(cleaningFee) || !isMoney(serviceFeePercent)) {
    console.error("[booking] stay or bookingSettings is missing price fields", slug);
    throw Response.json({ error: "Stay can't be booked right now" }, { status: 500 });
  }
  const guests = typeof maxGuests === "number" && Number.isInteger(maxGuests) && maxGuests > 0 ? maxGuests : 1;
  return { slug, title, pricePerNight, cleaningFee, maxGuests: guests, serviceFeePercent };
}

/** Body → stay + checked dates/guests, or a 400/404/422 Response. */
export async function readStayRequest(body: Record<string, unknown>): Promise<{ stay: BookableStay; request: ValidStayRequest }> {
  const slug = parseSlug(body.stay);
  if (!slug) fail(400, "invalid_body");
  const stay = await loadBookableStay(slug);
  const checked = validateStayRequest({ checkIn: body.checkIn, checkOut: body.checkOut, guests: body.guests }, stay.maxGuests);
  if (!checked.ok) fail(422, checked.reason);
  return { stay, request: checked.value };
}

export function buildQuote(stay: BookableStay, request: ValidStayRequest): Quote {
  const price = priceStay({ ...stay, nights: request.nights });
  return {
    stay: stay.slug,
    stayTitle: stay.title,
    checkIn: request.checkIn,
    checkOut: request.checkOut,
    nights: request.nights,
    guests: request.guests,
    currency: "usd",
    pricePerNightCents: price.pricePerNightCents,
    nightlySubtotalCents: price.nightlySubtotalCents,
    cleaningFeeCents: price.cleaningFeeCents,
    serviceFeePercent: stay.serviceFeePercent,
    serviceFeeCents: price.serviceFeeCents,
    totalCents: price.totalCents,
  };
}
