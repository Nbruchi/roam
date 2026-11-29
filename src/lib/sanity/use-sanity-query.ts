import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { fetchUrl, sanityUrl, type QueryParams } from "./fetch";

/** Loads one key's data. Errors with `status` 0 or >= 500 are retried once. */
export type Fetcher<T = unknown> = (signal: AbortSignal) => Promise<T>;

/** Matches the CDN's `max-age=60`: inside this window a result is fresh and nothing is requested. */
export const STALE_MS = 60_000;
const MAX_KEYS = 50;
const RETRY_DELAY_MS = 800;

type Entry = {
  data?: unknown;
  /** A load failed and there is nothing to show. */
  error?: Error;
  /** A refresh failed but earlier data is still on screen. */
  refreshError?: Error;
  /** A request is running while earlier data is on screen. */
  revalidating: boolean;
  /** When the last request finished (success or failure). Drives freshness. */
  attemptedAt: number;
};

type Flight = { controller: AbortController; waiters: number; done: Promise<void> };

// A tiny external store, read with useSyncExternalStore. A plain Map read during render would be
// invisible to React Compiler; the store subscribes properly.
const entries = new Map<string, Entry>();
const flights = new Map<string, Flight>();
/** The latest fetcher each mounted hook registered for its key. */
const fetchers = new Map<string, Fetcher>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function patch(key: string, next: Partial<Entry>) {
  const prev = entries.get(key);
  entries.delete(key); // re-insert so the oldest-written key is first in line for eviction
  entries.set(key, { revalidating: false, attemptedAt: 0, ...prev, ...next });
  while (entries.size > MAX_KEYS) entries.delete(entries.keys().next().value as string);
  listeners.forEach((l) => l());
}

const abortError = () => Object.assign(new Error("Aborted"), { name: "AbortError" });

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(abortError());
      },
      { once: true },
    );
  });
}

/** One retry after a pause for network errors (status 0) and server errors; 4xx never retries. */
async function withRetry<T>(attempt: () => Promise<T>, signal: AbortSignal): Promise<T> {
  try {
    return await attempt();
  } catch (error) {
    const { name, status } = error as { name?: string; status?: number };
    const retriable = name !== "AbortError" && (!status || status >= 500);
    if (!retriable || signal.aborted) throw error;
    await sleep(RETRY_DELAY_MS, signal);
    return attempt();
  }
}

async function run(key: string, flight: Flight) {
  try {
    const fetcher = fetchers.get(key);
    if (!fetcher) throw new Error(`No fetcher for ${key}`);
    const data = await withRetry(() => fetcher(flight.controller.signal), flight.controller.signal);
    patch(key, { data, error: undefined, refreshError: undefined, revalidating: false, attemptedAt: Date.now() });
  } catch (e) {
    const error = e as Error;
    if (error.name === "AbortError") patch(key, { revalidating: false });
    else if (entries.get(key)?.data !== undefined) {
      patch(key, { refreshError: error, revalidating: false, attemptedAt: Date.now() });
    } else patch(key, { error, revalidating: false, attemptedAt: Date.now() });
  } finally {
    if (flights.get(key) === flight) flights.delete(key);
  }
}

/**
 * Joins the running request for this key or starts one. `release` says this caller no longer
 * needs it; when nobody does, the request is aborted.
 */
function start(key: string) {
  let flight = flights.get(key);
  if (!flight) {
    const created: Flight = { controller: new AbortController(), waiters: 0, done: Promise.resolve() };
    flights.set(key, created);
    patch(key, { revalidating: entries.get(key)?.data !== undefined, error: undefined, refreshError: undefined });
    created.done = run(key, created);
    flight = created;
  }
  const joined = flight;
  joined.waiters++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    joined.waiters--;
    if (joined.waiters === 0 && flights.get(key) === joined) {
      flights.delete(key);
      joined.controller.abort();
    }
  };
  return { done: joined.done, release };
}

/** Request now, whatever the entry's age. Not cancelled when the caller unmounts. */
function fetchNow(key: string): Promise<void> {
  const { done, release } = start(key);
  return done.finally(release);
}

const isStale = (key: string) => {
  const entry = entries.get(key);
  return !entry || Date.now() - entry.attemptedAt >= STALE_MS;
};

/** Stores data for a key as if it had just loaded, so a hook on that key shows it without a request. */
export function seedQuery(key: string, data: unknown) {
  patch(key, { data, error: undefined, refreshError: undefined, attemptedAt: Date.now() });
}

export type SanityQueryOptions = {
  /** Keep showing the last result while a new query loads. Never for pages of a single record. */
  keepPrevious?: boolean;
  /** False waits (for example until an id is known). Defaults to true. */
  enabled?: boolean;
};

/** Reads a GROQ query from Sanity's CDN. The URL is the cache key. See `useCachedQuery`. */
export function useSanityQuery<T>(query: string, params: QueryParams = {}, options: SanityQueryOptions = {}) {
  const key = sanityUrl(query, params);
  return useCachedQuery<T>(key, (signal) => fetchUrl<T>(key, signal), options);
}

/**
 * Any keyed read, cached for the session: fresh for a minute, then shown immediately while a newer
 * copy loads in the background. Equal keys share one entry and one request.
 *
 * - `isPending`: nothing to show yet. `error`: the first load failed (use `retry`).
 * - `refresh()`: pull to refresh; `refreshing` is true only while that runs.
 * - `refreshError`: a refresh failed but `data` is still showing.
 */
export function useCachedQuery<T>(key: string, fetcher: Fetcher<T>, options: SanityQueryOptions = {}) {
  const { keepPrevious = false, enabled = true } = options;
  // The third argument is the server render's snapshot (app.json has web.output "server"): empty.
  const entry = useSyncExternalStore(
    subscribe,
    () => entries.get(key),
    () => undefined,
  );
  const [pulling, setPulling] = useState(false);

  // Registered before the effects below run, and refreshed every render so it closes over the
  // latest values (for example the session token getter).
  useEffect(() => {
    fetchers.set(key, fetcher as Fetcher);
  });

  useEffect(() => {
    if (!enabled || !isStale(key)) return;
    return start(key).release;
  }, [key, enabled]);

  // Coming back to the app after a while refreshes what's on screen.
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && isStale(key)) void fetchNow(key);
    });
    return () => sub.remove();
  }, [key, enabled]);

  const refresh = useCallback(async () => {
    setPulling(true);
    try {
      await fetchNow(key);
    } finally {
      setPulling(false);
    }
  }, [key]);

  const retry = useCallback(() => {
    void fetchNow(key);
  }, [key]);

  // The last result stays in state, so it survives a key change (keepPrevious).
  const current = entry?.data as T | undefined;
  const [shown, setShown] = useState<T | undefined>(current);
  if (current !== undefined && current !== shown) setShown(current);

  const error = entry?.error;
  const data = current ?? (keepPrevious && !error ? shown : undefined);

  return {
    data,
    error,
    isPending: data === undefined && !error,
    /** True once `data` is the answer to this exact query, not a kept previous result. */
    isCurrent: current !== undefined,
    refreshing: pulling,
    refresh,
    retry,
    refreshError: entry?.refreshError,
  };
}
