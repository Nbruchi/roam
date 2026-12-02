// Plain TS (no React Native). Used by the hooks in ./hooks.ts.
// Hard constraints are always GROQ filters with values passed as params; the query string only
// says which clauses apply. Soft words never filter. The search route runs these through Sanity
// Context, which has no params, so src/server/search/context.ts inlines only checked values.

import type { Filters } from "@/lib/search/parse";
import type { Sort } from "@/lib/search/sort";

const PHOTO = `{alt, hotspot, asset->{url, metadata{lqip}}}`;

const STAY_CARD_FIELDS = `
  "id": slug.current,
  title,
  "type": propertyType,
  "city": location.city,
  "state": location.state,
  pricePerNight,
  rating,
  reviewCount,
  highlights,
  "photo": photos[0]${PHOTO}`;

export const STAY_CARD = `{${STAY_CARD_FIELDS}}`;

export type GroqFilter = { filter: string; params: Record<string, string | number | boolean | string[]> };

export function buildStayFilter(f: Partial<Filters>): GroqFilter {
  const clauses = ['_type == "property"', '!(_id in path("drafts.**"))'];
  const params: GroqFilter["params"] = {};
  if (f.type) {
    clauses.push("propertyType == $type");
    params.type = f.type;
  }
  if (f.avoidTypes?.length) {
    clauses.push("!(propertyType in $avoidTypes)");
    params.avoidTypes = f.avoidTypes;
  }
  if (f.place) {
    clauses.push("(location.state == $place || lower(location.city) == lower($place))");
    params.place = f.place;
  }
  if (f.minPrice) {
    clauses.push("pricePerNight >= $minPrice");
    params.minPrice = f.minPrice;
  }
  if (f.maxPrice) {
    clauses.push("pricePerNight <= $maxPrice");
    params.maxPrice = f.maxPrice;
  }
  if (f.guests) {
    clauses.push("maxGuests >= $guests");
    params.guests = f.guests;
  }
  if (f.bedrooms) {
    clauses.push("bedrooms >= $bedrooms");
    params.bedrooms = f.bedrooms;
  }
  if (f.pets === "wanted") clauses.push("petsAllowed == true");
  if (f.pets === "avoided") clauses.push("petsAllowed != true");
  if (f.amenities?.length) {
    clauses.push("count(amenities[@ in $amenities]) == $amenityCount");
    params.amenities = f.amenities;
    params.amenityCount = f.amenities.length;
  }
  if (f.avoidAmenities?.length) {
    clauses.push("count(amenities[@ in $avoidAmenities]) == 0");
    params.avoidAmenities = f.avoidAmenities;
  }
  return { filter: clauses.join(" && "), params };
}

const ORDER: Record<Sort, string> = {
  best: "order(rating desc, reviewCount desc)",
  priceLow: "order(pricePerNight asc, rating desc)",
  priceHigh: "order(pricePerNight desc, rating desc)",
  rating: "order(rating desc, reviewCount desc)",
};

/** Filtered and sorted without embeddings. Safe to run from the app. */
export const listQuery = (f: Partial<Filters>, sort: Sort = "best") => {
  const { filter, params } = buildStayFilter(f);
  return { query: `*[${filter}] | ${ORDER[sort]} [0...100] ${STAY_CARD}`, params };
};

/** Ranked by meaning with the dataset embeddings. A normal CDN read, like every other query. */
export const semanticQuery = (f: Partial<Filters>, text: string) => {
  const { filter, params } = buildStayFilter(f);
  return {
    query: `*[${filter}] | score(text::semanticSimilarity($text)) | order(_score desc, rating desc) [0...100] ${STAY_CARD}`,
    params: { ...params, text },
  };
};

/** Search results: Best match with ranking words ranks by meaning; everything else is a sorted list. */
export const searchQuery = (f: Filters, sort: Sort) =>
  sort === "best" && f.soft.length > 0 ? semanticQuery(f, f.soft.join(" ")) : listQuery(f, sort);

export const countQuery =(f: Partial<Filters>) => {
  const { filter, params } = buildStayFilter(f);
  return { query: `count(*[${filter}])`, params };
};

export const STAY_QUERY = `*[_type == "property" && slug.current == $id && !(_id in path("drafts.**"))][0]{${STAY_CARD_FIELDS},
  maxGuests,
  petsAllowed,
  amenities,
  description,
  cleaningFee,
  "photos": photos[]${PHOTO},
  "host": host->{name, isSuperhost, joinedYear, bio, "photo": photo${PHOTO}},
  houseRules{checkInTime, checkOutTime, quietHoursStart, quietHoursEnd, smokingAllowed, partiesAllowed, additionalRules},
  "cancellation": cancellationPolicy->{headline, summary, fullRefundDaysBefore, terms}
}`;

/** Cards for the guest's saved stays (`$ids`: slugs). Order comes from the saved list, not the query. */
export const SAVED_STAYS_QUERY = `*[_type == "property" && slug.current in $ids && !(_id in path("drafts.**"))]{${STAY_CARD_FIELDS}}`;

export const BOOKING_SETTINGS_QUERY = `*[_id == "bookingSettings"][0]{serviceFeePercent}`;

export const CITIES_QUERY = `array::unique(*[_type == "property" && !(_id in path("drafts.**"))].location.city)`;

/** Roam-wide policy text, read by /api/ask to check Knowledge Base quotes word for word. */
export const POLICY_TEXT_QUERY = `*[_type == "policy" && !(_id in path("drafts.**"))]{title, body}`;

/** Profile tab: the design's "Free cancellation" card (the moderate policy) and the Roam policies its sheets show. */
export const PROFILE_CONTENT_QUERY = `{
  "cancellation": *[_type == "cancellationPolicy" && slug.current == "moderate" && !(_id in path("drafts.**"))][0]{headline, summary},
  "policies": *[_type == "policy" && slug.current in ["support", "cancellations"] && !(_id in path("drafts.**"))]{title, "slug": slug.current, body}
}`;
