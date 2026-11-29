// POST /api/search. Checks the Clerk session, reads the sentence with Jev (or takes structured
// filters for a refinement), builds GROQ in code, and runs it through the roam-search Context
// endpoint. Body: `{ text, sort }` or `{ filters, sort }`.
// Response: `SearchResponse` (`{ filters, results, source: "jev" | "code" | "filters", ignored }`).

import { CITIES_QUERY, searchQuery } from "@/lib/sanity/queries";
import { sanityQuery } from "@/lib/sanity/fetch";
import type { StayCard } from "@/lib/sanity/types";
import { findNumbers } from "@/lib/search/numbers";
import { isVibe } from "@/lib/search/options";
import { matchPlace, parse, type Filters } from "@/lib/search/parse";
import { toFilters, type Ignored } from "@/lib/search/read";
import type { SearchSource } from "@/lib/search/request";
import { requireSession } from "@/server/auth";
import { parseBody } from "@/server/search/body";
import { ContextError, runGroq } from "@/server/search/context";
import { readSentence } from "@/server/search/jev";

const CITIES_TTL_MS = 5 * 60_000;
let cities: { list: string[]; at: number } | undefined;

/** Known city names (public CDN read), cached for five minutes. Empty if the read fails. */
async function knownCities(): Promise<string[]> {
  if (cities && Date.now() - cities.at < CITIES_TTL_MS) return cities.list;
  try {
    const list = await sanityQuery<string[]>(CITIES_QUERY);
    cities = { list, at: Date.now() };
    return list;
  } catch (error) {
    console.warn("[search] cities unavailable; places limited to states", (error as Error).message);
    return cities?.list ?? [];
  }
}

/** The code reading, used when Jev fails. Free words aren't vibes, so they don't rank here. */
function codeReading(text: string, cityList: string[]): Filters {
  const f = parse(text, cityList);
  return { ...f, soft: f.soft.filter(isVibe) };
}

export async function POST(request: Request) {
  await requireSession(request);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const cityList = await knownCities();
  const body = parseBody(raw, cityList);
  if (typeof body === "string") return Response.json({ error: body }, { status: 400 });

  let filters: Filters;
  let source: Exclude<SearchSource, "local"> = "filters";
  let ignored: Ignored[] = [];
  if ("text" in body) {
    const numbers = findNumbers(body.text);
    source = "jev";
    try {
      const answers = await readSentence(body.text, numbers);
      ({ filters, ignored } = toFilters(answers, numbers, matchPlace(body.text, cityList)?.canonical));
    } catch (error) {
      // Cause: Jev (network, key, timeout). Search still works on the code reading.
      console.warn("[search] Jev failed; using the code parser", (error as Error).message);
      filters = codeReading(body.text, cityList);
      source = "code";
    }
  } else {
    filters = body.filters;
  }

  const { query, params } = searchQuery(filters, body.sort);
  try {
    const results = await runGroq<StayCard[]>(query, params, cityList);
    return Response.json({ filters, results, source, ignored });
  } catch (error) {
    // Cause: the query (GROQ error), the endpoint (token, URL, timeout), or a refused literal.
    const kind = error instanceof ContextError ? "context" : "unexpected";
    console.error(`[search] ${kind} failure`, (error as Error).message);
    return Response.json({ error: "Search is unavailable" }, { status: 502 });
  }
}
