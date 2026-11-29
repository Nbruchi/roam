// Validates what the app sends to /api/search. Anything unknown is dropped, so only checked,
// code-owned values reach a query.

import { SORT_LABELS, type Sort } from "@/lib/search/sort";
import { emptyFilters, STATES, type Filters } from "@/lib/search/parse";
import { inRange, isAmenity, isPropertyType, isVibe, RANGES } from "@/lib/search/options";

export const MAX_TEXT = 300;

export type SearchBody = { text: string; sort: Sort } | { filters: Filters; sort: Sort };

const STATE_CODES = new Set(Object.values(STATES));

const num = (v: unknown, range: readonly [number, number]) => (typeof v === "number" && inRange(v, range) ? v : undefined);
const list = <T,>(v: unknown, is: (x: unknown) => x is T): T[] => (Array.isArray(v) ? Array.from(new Set(v.filter(is))) : []);

export function cleanFilters(raw: unknown, knownCities: string[]): Filters {
  const r = (raw ?? {}) as Record<string, unknown>;
  const f = emptyFilters();
  if (isPropertyType(r.type)) f.type = r.type;
  f.avoidTypes = list(r.avoidTypes, isPropertyType).filter((t) => t !== f.type);
  if (typeof r.place === "string" && (STATE_CODES.has(r.place) || knownCities.includes(r.place))) f.place = r.place;
  f.minPrice = num(r.minPrice, RANGES.price);
  f.maxPrice = num(r.maxPrice, RANGES.price);
  f.guests = num(r.guests, RANGES.guests);
  f.bedrooms = num(r.bedrooms, RANGES.bedrooms);
  if (r.pets === "wanted" || r.pets === "avoided") f.pets = r.pets;
  f.amenities = list(r.amenities, isAmenity);
  f.avoidAmenities = list(r.avoidAmenities, isAmenity).filter((a) => !f.amenities.includes(a));
  // Only vibes rank on the server; free words from the app's local fallback are dropped.
  f.soft = list(r.soft, isVibe);
  f.avoidSoft = list(r.avoidSoft, isVibe);
  return f;
}

/** The parsed body, or an error message for a 400. */
export function parseBody(raw: unknown, knownCities: string[]): SearchBody | string {
  if (!raw || typeof raw !== "object") return "Body must be a JSON object";
  const b = raw as Record<string, unknown>;
  const sort = (b.sort ?? "best") as Sort;
  if (!(sort in SORT_LABELS)) return "Unknown sort";
  if (typeof b.text === "string") {
    const text = b.text.trim();
    if (!text) return "Empty text";
    if (text.length > MAX_TEXT) return `Text over ${MAX_TEXT} characters`;
    return { text, sort };
  }
  if (b.filters && typeof b.filters === "object") return { filters: cleanFilters(b.filters, knownCities), sort };
  return "Send text or filters";
}
