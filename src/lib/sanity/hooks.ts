import { useAuth } from "@clerk/expo";

import type { PropertyType } from "@/data/stay-types";
import { emptyFilters, parse, type Filters } from "@/lib/search/parse";
import { inSavedOrder } from "@/lib/saved/saved-stays";
import { searchKey, type SearchRequest, type SearchResponse } from "@/lib/search/request";

import { sanityQuery } from "./fetch";
import {
  BOOKING_SETTINGS_QUERY,
  CITIES_QUERY,
  countQuery,
  listQuery,
  PROFILE_CONTENT_QUERY,
  SAVED_STAYS_QUERY,
  searchQuery,
  STAY_QUERY,
} from "./queries";
import type { BookingSettings, ProfileContent, StayCard, StayDetail } from "./types";
import { seedQuery, useCachedQuery, useSanityQuery } from "./use-sanity-query";

/** The route reads the sentence with Jev and queries through Context; past this, the app falls back. */
const ROUTE_TIMEOUT_MS = 8_000;

/** Home: every stay, or one type, best rated first. */
export function useStays(type?: PropertyType) {
  const { query, params } = listQuery({ type });
  return useSanityQuery<StayCard[]>(query, params, { keepPrevious: true });
}

export function useStay(id: string | undefined) {
  return useSanityQuery<StayDetail | null>(STAY_QUERY, { id: id ?? "" }, { enabled: !!id });
}

/**
 * Cards for saved stays, in saved order (newest first). Slugs no longer published are skipped.
 * The query param is sorted so reordering the same set reuses one cached URL.
 */
export function useSavedStayCards(ids: string[]) {
  const result = useSanityQuery<StayCard[]>(SAVED_STAYS_QUERY, { ids: [...ids].sort() }, {
    enabled: ids.length > 0,
    keepPrevious: true,
  });
  return { ...result, data: result.data ? inSavedOrder(ids, result.data) : undefined };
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

class RouteError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "RouteError";
    this.status = status;
  }
}

/** POST /api/search with the session token. Throws RouteError on any failure, including the timeout. */
async function routeSearch(
  request: SearchRequest,
  getToken: () => Promise<string | null>,
  signal: AbortSignal,
): Promise<SearchResponse> {
  const token = await getToken();
  if (!token) throw new RouteError("No session token", 401);
  // Our own controller, so a timeout (fall back) can be told apart from the caller aborting (stop).
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ROUTE_TIMEOUT_MS);
  try {
    // Relative: resolves to the dev server in development (production needs an `origin`).
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!res.ok) throw new RouteError(`Search route failed (${res.status})`, res.status);
    return (await res.json()) as SearchResponse;
  } catch (error) {
    if (error instanceof RouteError) throw error;
    if (signal.aborted) throw error; // the caller stopped; not a failure
    throw new RouteError(timedOut ? "Search route timed out" : `Search route unreachable: ${(error as Error).message}`, 0);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}

/** The route failed: parse in the app and read the public CDN, as before plan 10. */
async function localSearch(request: SearchRequest, cities: string[], signal: AbortSignal): Promise<SearchResponse> {
  const filters = "text" in request ? parse(request.text, cities) : request.filters;
  const { query, params } = searchQuery(filters, request.sort);
  const results = await sanityQuery<StayCard[]>(query, params, signal);
  return { filters, results, source: "local" };
}

/** No search yet: every stay, best match first (as if all filters were cleared). */
const ALL_STAYS: SearchRequest = { filters: emptyFilters(), sort: "best" };

/** Structured filters (chips, the sheet, sort, or no search yet): one plain GET to the public CDN, like Home. */
async function cdnSearch(filters: Filters, sort: SearchRequest["sort"], signal: AbortSignal): Promise<SearchResponse> {
  const { query, params } = searchQuery(filters, sort);
  const results = await sanityQuery<StayCard[]>(query, params, signal);
  return { filters, results, source: "filters" };
}

/**
 * Search results. A new sentence goes to POST /api/search (Jev reads it); its response also seeds the
 * matching filters request, so adopting the reading costs no request. Filters requests (and no search
 * yet) read the CDN directly, since the route wouldn't run Jev for them. If the route fails or takes
 * over 8 s, the app parses the sentence itself and reads the CDN (`source: "local"`).
 */
export function useSearchResults(request: SearchRequest | null) {
  const { getToken } = useAuth();
  const { data: cities = [] } = useCities();
  const active = request ?? ALL_STAYS;
  return useCachedQuery<SearchResponse>(
    searchKey(active),
    async (signal) => {
      if (!("text" in active)) return cdnSearch(active.filters, active.sort, signal);
      try {
        const res = await routeSearch(active, getToken, signal);
        seedQuery(searchKey({ filters: res.filters, sort: active.sort }), res);
        return res;
      } catch (error) {
        if (signal.aborted) throw error;
        console.warn("[search] route failed; searching on the device", (error as Error).message);
        return localSearch(active, cities, signal);
      }
    },
    { keepPrevious: true },
  );
}

/** Profile tab: the cancellation card and the support / cancellations policy text. */
export function useProfileContent() {
  return useSanityQuery<ProfileContent>(PROFILE_CONTENT_QUERY);
}
