import type { PropertyType } from "@/data/stay-types";
import type { Filters } from "@/lib/search/parse";
import type { Sort } from "@/lib/search/sort";

import { BOOKING_SETTINGS_QUERY, CITIES_QUERY, countQuery, listQuery, semanticQuery, STAY_QUERY } from "./queries";
import type { BookingSettings, StayCard, StayDetail } from "./types";
import { useSanityQuery } from "./use-sanity-query";

/** Home: every stay, or one type, best rated first. */
export function useStays(type?: PropertyType) {
  const { query, params } = listQuery({ type });
  return useSanityQuery<StayCard[]>(query, params, { keepPrevious: true });
}

export function useStay(id: string | undefined) {
  return useSanityQuery<StayDetail | null>(STAY_QUERY, { id: id ?? "" }, { enabled: !!id });
}

/** Roam-wide fee percent for the sample total. Null until the singleton exists. */
export function useBookingSettings() {
  return useSanityQuery<BookingSettings | null>(BOOKING_SETTINGS_QUERY);
}

/** Live "Show N stays" count for the filter sheet. Hard constraints only. */
export function useStayCount(filters: Filters) {
  const { query, params } = countQuery(filters);
  return useSanityQuery<number>(query, params, { keepPrevious: true });
}

/** City names the parser recognizes as places. */
export function useCities() {
  return useSanityQuery<string[]>(CITIES_QUERY);
}

/**
 * Search results. Best match with soft words ranks by meaning (`text::semanticSimilarity`, run by
 * the CDN like any other query); everything else is a filtered, sorted list.
 */
export function useSearchResults(filters: Filters, sort: Sort) {
  const { query, params } =
    sort === "best" && filters.soft.length > 0
      ? semanticQuery(filters, filters.soft.join(" "))
      : listQuery(filters, sort);
  return useSanityQuery<StayCard[]>(query, params, { keepPrevious: true });
}
