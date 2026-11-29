// Server only (reads SANITY_ORGANIZATION_TOKEN). Import only from `+api` files.
// Runs GROQ through the `roam-search` Sanity Context endpoint's `groq_query` tool, called from code
// (no LLM). The tool takes `{ query }` only: GROQ params aren't supported (plan 10, step 1). So the
// params `buildStayFilter` produced are written into the query here, and only after each value
// passes `groqLiteral`, which accepts nothing but checked, code-owned values. Guest text never
// reaches a query.

import type { QueryParams } from "@/lib/sanity/fetch";
import { STATES } from "@/lib/search/parse";
import { isAmenity, isPropertyType, isVibe, RANGES, inRange } from "@/lib/search/options";
import { callContextTool, ContextError } from "@/server/context-rpc";

export { ContextError } from "@/server/context-rpc";

const STATE_CODES = new Set(Object.values(STATES));
const anyRange: readonly [number, number] = [0, Math.max(...Object.values(RANGES).map((r) => r[1]))];

/**
 * A value as a GROQ literal, or a throw. Allowed: property types, amenity keys and vibes from
 * options.ts, whole numbers within the known ranges, a state code, a known city, and the ranking
 * text built from vibes.
 */
export function groqLiteral(name: string, value: QueryParams[string], knownCities: string[]): string {
  const ok = (() => {
    switch (name) {
      case "type":
        return isPropertyType(value);
      case "avoidTypes":
        return Array.isArray(value) && value.every(isPropertyType);
      case "amenities":
      case "avoidAmenities":
        return Array.isArray(value) && value.every(isAmenity);
      case "place":
        return typeof value === "string" && (STATE_CODES.has(value) || knownCities.includes(value));
      case "text":
        return typeof value === "string" && value.split(" ").every(isVibe);
      case "minPrice":
      case "maxPrice":
        return typeof value === "number" && inRange(value, RANGES.price);
      case "guests":
        return typeof value === "number" && inRange(value, RANGES.guests);
      case "bedrooms":
        return typeof value === "number" && inRange(value, RANGES.bedrooms);
      case "amenityCount":
        return typeof value === "number" && inRange(value, anyRange);
      default:
        return false;
    }
  })();
  if (!ok) throw new ContextError(`Refusing to inline $${name}: not a checked value`);
  return JSON.stringify(value);
}

/** Replaces every `$name` with its checked literal. A `$name` with no param throws. */
export function inlineParams(query: string, params: QueryParams, knownCities: string[]): string {
  return query.replace(/\$([A-Za-z_]\w*)/g, (_, name: string) => {
    if (!(name in params)) throw new ContextError(`No value for $${name}`);
    return groqLiteral(name, params[name], knownCities);
  });
}

/** Runs one query through `groq_query`. Throws ContextError for configuration, transport, or GROQ errors. */
export async function runGroq<T>(query: string, params: QueryParams, knownCities: string[]): Promise<T> {
  const inlined = inlineParams(query, params, knownCities);
  const text = await callContextTool(process.env.SANITY_CONTEXT_MCP_URL, "SANITY_CONTEXT_MCP_URL", "groq_query", {
    query: inlined,
  });
  let body: { result?: T };
  try {
    body = JSON.parse(text) as { result?: T };
  } catch {
    throw new ContextError(`groq_query returned non-JSON: ${text.slice(0, 200)}`);
  }
  if (body.result === undefined) throw new ContextError("groq_query returned no result");
  return body.result;
}
