// Plain TS (no React Native). Used by the hooks in ./hooks.ts.
// Hard constraints are always GROQ filters with values passed as params; the query string only
// says which clauses apply. Soft words never filter.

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
  if (f.place) {
    clauses.push("(location.state == $place || lower(location.city) == lower($place))");
    params.place = f.place;
  }
  if (f.maxPrice) {
    clauses.push("pricePerNight <= $maxPrice");
    params.maxPrice = f.maxPrice;
  }
  if (f.guests) {
    clauses.push("maxGuests >= $guests");
    params.guests = f.guests;
  }
  if (f.pets) clauses.push("petsAllowed == true");
  if (f.amenities?.length) {
    clauses.push("count(amenities[@ in $amenities]) == $amenityCount");
    params.amenities = f.amenities;
    params.amenityCount = f.amenities.length;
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

export const countQuery = (f: Partial<Filters>) => {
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

export const BOOKING_SETTINGS_QUERY = `*[_id == "bookingSettings"][0]{serviceFeePercent}`;

export const CITIES_QUERY = `array::unique(*[_type == "property" && !(_id in path("drafts.**"))].location.city)`;
