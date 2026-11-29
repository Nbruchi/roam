// Plain TS. What the app sends to POST /api/search and what comes back.

import type { StayCard } from "@/lib/sanity/types";

import type { Filters } from "./parse";
import type { Sort } from "./sort";

/** A new sentence (the route, Jev reads it) or structured filters (read straight from the CDN, no route). */
export type SearchRequest = { text: string; sort: Sort } | { filters: Filters; sort: Sort };

/**
 * Who read the search: `jev` (the route, Jev read the sentence), `code` (the route, Jev failed so
 * the code parser read it), `filters` (structured filters read from the CDN in the app; the route also returns it for a filters body), `local` (the route failed; the app
 * parsed it and read the CDN).
 */
export type SearchSource = "jev" | "code" | "filters" | "local";

export type SearchResponse = {
  filters: Filters;
  results: StayCard[];
  source: SearchSource;
  ignored?: { reason: string; raw?: string }[];
};

/** Cache key for a request. Equal requests share one entry. */
export const searchKey = (r: SearchRequest) => `search:${JSON.stringify(r)}`;

/** Results that may have missed part of the sentence. */
export const isQuickResult = (source: SearchSource) => source === "code" || source === "local";
