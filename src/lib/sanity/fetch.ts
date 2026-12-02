// Reads published content from Sanity's public API CDN with a plain GET. The dataset is public, so
// no token is sent and none ever ships in the app. Values always go in as GROQ params, never into
// the query string itself. Plain TS (no React Native imports).
//
// The CDN answers `cache-control: public, max-age=60, ...` and Android's OkHttp disk cache honors
// it, so the same URL within a minute can come from disk. Param names are sorted so equal queries
// make equal URLs (and so one cache entry).

const projectId = process.env.EXPO_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.EXPO_PUBLIC_SANITY_DATASET ?? "production";
const API_VERSION = "v2026-11-01";

export class SanityError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SanityError";
    this.status = status;
  }
}

export type QueryParams = Record<string, string | number | boolean | string[]>;

/**
 * The full request URL. Also the cache key for this query. `cdn: false` reads the live API instead
 * of the CDN, for values that must be current (the server's booking price).
 */
export function sanityUrl(query: string, params: QueryParams = {}, options: { cdn?: boolean } = {}): string {
  if (!projectId) throw new SanityError("EXPO_PUBLIC_SANITY_PROJECT_ID isn't set", 0);
  const parts = [`query=${encodeURIComponent(query)}`, "perspective=published"];
  for (const name of Object.keys(params).sort()) {
    parts.push(`${encodeURIComponent(`$${name}`)}=${encodeURIComponent(JSON.stringify(params[name]))}`);
  }
  const host = options.cdn === false ? "api.sanity.io" : "apicdn.sanity.io";
  return `https://${projectId}.${host}/${API_VERSION}/data/query/${dataset}?${parts.join("&")}`;
}

export async function fetchUrl<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new SanityError("Network error", 0);
  }
  if (!res.ok) throw new SanityError(`Sanity query failed (${res.status})`, res.status);
  const body = (await res.json()) as { result: T };
  return body.result;
}

export const sanityQuery = <T>(query: string, params: QueryParams = {}, signal?: AbortSignal, options?: { cdn?: boolean }) =>
  fetchUrl<T>(sanityUrl(query, params, options), signal);
