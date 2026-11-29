# 10 · Server search: Jev reads the sentence, Context runs the query

Status: done

## Goal
Search runs on the server. The guest's sentence goes to an API route. Jev reads every filter as wanted, avoided, or not mentioned, and says what each number in the sentence means. Code turns those answers into GROQ (exact filters plus embedding ranking) and runs it through the `roam-search` Sanity Context endpoint. Refinements (chips, filter sheet, sort) go through the same route without Jev. If the route fails, the app falls back to today's in-app parser and a CDN read.

## Decisions
- **Jev call (user's answer):** `experimental_decide` from `ai` with `typeSafeAi.decisionModel('jev-latest')` from `@ai-sdk/typesafe-ai`. `experimental_evaluate` is a deprecated alias in `ai@7`. The provider reads `TYPESAFE_AI_API_KEY` (already in `.env.example`). Question types: `choice` for options, `boolean` is unused. Answers come back as `answers[id].choice` plus `probabilities`.
- **Code owns every option.** `src/lib/search/options.ts` (plain TS) lists everything Jev may choose from:
  - **Types:** the 4 in `PropertyType`.
  - **Amenities:** the 14 `AMENITY_KEYS`. Each has a label and a few synonyms for the question text (reusing the words in `parse.ts`, e.g. hot tub = "jacuzzi, spa").
  - **Pets:** one option.
  - **Vibes:** a fixed list from the live data's `vibe` tags: quiet, cozy, secluded, romantic, luxury, modern, rustic, stylish, charming, relaxing, lively, walkable, family, budget, sunny, snow, tropical, coastal, desert, forest, lake, mountain, garden, wine, views, industrial, plants, autumn (28, checked with GROQ on 2026-11-29). A vibe stays a ranking word; it never filters.
- **One Jev call per sentence, one `choice` question per option.** Every option gets the same three answers: `wanted` ("the guest asks for it or says they need it"), `avoided` ("the guest says no, without, not, or allergic to it"), and `not_mentioned`. An answer counts only if its probability is at least `0.85` (`MIN_PROBABILITY`, raised from 0.6 after step 1). Otherwise the option is treated as `not_mentioned`. State is `{ sentence }`. That's about 47 option questions plus the number questions, all in one batched call. If the API caps the number of questions per call, the build splits the batch into parallel calls and records the cap.
- **Numbers: code finds them, Jev labels them.** `src/lib/search/numbers.ts` finds every number in the sentence (`$300`, `300`, `1.5k`, and the words one through twelve), each with the text around it. Each number gets one `choice` question, "What does `<mention>` mean in the sentence?", with these options:
  - `maxPricePerNight`, `minPricePerNight`, `totalBudget`, `nights`, `guests`, `bedrooms`, `other` (dates, pet counts, years, etc.).
  - Code keeps the value. Jev only picks its meaning. Values outside a sane range are dropped (price 1–100,000, guests 1–50, bedrooms 1–20, nights 1–60). If two numbers get the same meaning, the one with the higher probability wins.
  - `totalBudget` together with `nights` sets `maxPrice = floor(total / nights)` (fees not included). `totalBudget` without `nights` is dropped and listed in `ignored`.
- **Place stays in code.** The existing `parse.ts` place matcher, with the known-city list fetched by the route from the CDN. Jev isn't asked about places.
- **Filters gain avoided values and two numbers.** `Filters` becomes:
  `{ type?, avoidTypes[], place?, minPrice?, maxPrice?, guests?, bedrooms?, pets?: "wanted" | "avoided", amenities[], avoidAmenities[], soft[], avoidSoft[] }`.
  - If Jev wants several types, the one with the highest probability becomes `type` and the others are dropped (the filter sheet holds a single type).
  - `soft` = wanted vibes. Free words that aren't in the vibe list no longer rank, because only code-owned options count. The local fallback still uses leftover words.
- **GROQ, extended `buildStayFilter`** (still the single builder, values always params):
  - `avoidTypes` → `!(propertyType in $avoidTypes)`
  - `minPrice` → `pricePerNight >= $minPrice`
  - `bedrooms` → `bedrooms >= $bedrooms`
  - pets avoided → `petsAllowed != true`
  - `avoidAmenities` → `count(amenities[@ in $avoidAmenities]) == 0`
  - Ranking stays as it is: `score(text::semanticSimilarity($text))` with `$text` = the wanted vibes, only for Best match with vibes.
- **Avoided vibes (user's answer):** shown as chips ("Not lively") and left out of the ranking text. They never filter or lower a stay's rank.
- **Query runs through Context.** The route calls the `roam-search` endpoint's `groq_query` tool directly from code: an MCP client with HTTP transport and `Authorization: Bearer SANITY_ORGANIZATION_TOKEN`, `SANITY_CONTEXT_MCP_URL`. No LLM sees the query. Context adds the endpoint's GROQ filter to every `*[...]`, uses the endpoint's perspective (published), and supports `text::semanticSimilarity()` inside `score()` when embeddings are ready. Step 1 checks the parts the docs don't cover: the input schema of `groq_query` (does it take params?) and the shape of its result.
  - **No params, so safe literals (user's answer after step 1).** `groq_query` has no params. `buildStayFilter` keeps returning `{ filter, params }`, which the CDN reads still send as params. For Context, `inlineParams(query, params)` in `src/server/search/context.ts` replaces each `$name` with `groqLiteral(value)` (`JSON.stringify`). `groqLiteral` only accepts:
    - option keys that are in `options.ts`
    - whole numbers within the ranges above
    - a place that is in `STATES` or the known-city list
    - the wanted vibes, which come from the vibe list
    - Anything else throws. Guest text never reaches a query.
- **Refinements (user's answer):** every result list comes from the route. The body is either `{ text, sort }` (Jev reads the sentence) or `{ filters, sort }` (no Jev). The response is `{ filters, results, source: "jev" | "code", ignored }`. The app stores the returned `filters` in `SearchProvider`, so chips show what Jev read. It also seeds its cache for the matching `{ filters, sort }` key, so storing them doesn't fire a second request.
- **Fallback (user's answer):**
  - On the server: if Jev fails or times out (5 s), the route uses `parse(text, cities)` and still runs the query through Context, with `source: "code"`.
  - In the app: if the route fails, times out (8 s), or returns 401, the app runs `parse` plus today's CDN `semanticQuery`/`listQuery` (`source: "local"`).
  - A small muted line under the results count reads "Quick results: some details of your search may be missed." whenever `source` isn't `jev`.
- **Auth:** the route checks the Clerk session first. The app sends `Authorization: Bearer <getToken()>`, and the route calls `verifyToken` from `@clerk/backend` with `CLERK_SECRET_KEY`. A missing or invalid token gets 401 before any Jev or Context work runs.
- **Secrets stay server side.** Modules that read secrets live in `src/server/search/` and are imported only by `src/app/api/search+api.ts`, so Expo strips them from the client bundle. Plain shared logic (`options.ts`, `numbers.ts`, `queries.ts`, `parse.ts`) stays in `src/lib/` and holds no secrets.
- **Data hook:** `use-sanity-query.ts` is generalized into `useCachedQuery(key, fetcher, options)`, with the same external store, 60 s freshness, one retry, refetch on foreground, and `keepPrevious`. `useSanityQuery` becomes a thin wrapper around it. `useSearchResults` posts to `/api/search` through it, with a relative `fetch` that resolves to the dev server in development. Home, the stay page, cities, and the filter-sheet count stay on the CDN (public reads never need a route). The count uses the same `buildStayFilter`, so it matches the route.
- **Chips:** new selected chips are "No cabins", "No hot tub", "No pets", "Not lively", "Over $200", and "3+ bedrooms". Toggling one removes it, as today. The filter sheet keeps the fields it doesn't edit when it applies.
- **Analytics:** existing search events gain `search_source` (`jev` / `code` / `local`) and `avoided_count`. The sentence is never sent.
- **New dependencies (need your OK; part of approving this plan):**
  - `ai@7.0.184` and `@ai-sdk/typesafe-ai@3.0.44`, pinned exact (the AGENTS rule).
  - `@ai-sdk/mcp@2.0.106`, pinned exact: the MCP client for Context.
  - `@clerk/backend`, for `verifyToken`.
  - `zod`, a peer dependency of `@ai-sdk/typesafe-ai`.
  - All server-only. Installed with `npx expo install`, then pinned in `package.json`.
- **Hosting:** dev only (the Expo dev server serves `+api` routes to Expo Go). A production server (EAS Hosting, `origin`) is out of scope.

- **Step 1 findings (2026-11-29, Context part):**
  - `roam-search` serves `2lww1qli`/`production` with the `published` perspective. It wraps every `*[...]` in `_type != "sanity.agentContext" && (_type in ["property", "host", "policy"]) && (<ours>)`.
  - Tools: `initial_context`, `groq_query`, `schema_explorer`, `array_field_reader`. `groq_query`'s input is `{ query: string }` only.
  - **No params.** An undeclared `params` field is ignored. The query then fails with "param $maxPrice referenced, but not provided", and the error hints "GROQ parameters ($variable) are not supported. Use literal values instead".
  - The result is one text content item holding JSON `{ meta: { executedQuery, perspective, resultCount, returnedCount }, result }`. Context adds `_id` to every projection. Errors come back as `isError: true` with a text message.
  - Semantic ranking works: the hero query with literal values returned Lake Arrowhead (289), then Gatlinburg (225).

- **Step 1 findings (Jev part):**
  - `jev-latest` resolves to `jev-1.14.0`. 47 option questions in one call took 380–911 ms, and no cap was hit.
  - Answers on the hero sentence were all correct.
  - Jev also infers related options: "beach house" gave beach access wanted (0.82), "not too lively" gave quiet wanted (0.84), "anything but a cabin" gave rustic avoided (0.79) and forest avoided (0.64), and "quiet" gave lively avoided (0.69).
  - Named options came back at 0.90 or higher. So `MIN_PROBABILITY` is **0.85**, not 0.6.
  - The avoided criterion reads: "rejects it by name or a direct synonym; asking for something different or opposite is not avoiding it."
  - What remains at 0.85: "under $300" → budget vibe wanted (0.93). That's harmless, since a vibe only ranks.

## Out of scope
- Production hosting of API routes.
- Dates and availability (`nights` only helps convert a total budget).
- Policy Q&A (Knowledge Base endpoint): a separate plan, though it reuses the Clerk check and the Jev helper.
- Changing the Sanity schema or the `roam-search` endpoint's settings (beyond checking them).
- Weighting avoided vibes in the ranking.

## Steps

### 1. Spike: endpoint and Jev (no app code)
Blocked until the org token works (see You need to). In scratchpad scripts:
1. `npx sanity@latest context mcp get roam-search`: record the source (`2lww1qli`/`production`), the GROQ filter, the perspective, and whether semantic search is on.
2. MCP `tools/list`: record the `groq_query` input schema. Then `tools/call groq_query` with the hero query (cabin, pets, hot tub, max 300, ranked by "quiet") and record the result shape. Expected: Lake Arrowhead, then Gatlinburg (as in plan 07). If there's no params argument, stop and ask.
3. One `experimental_decide` call with five option questions and one number question on the hero sentence. Record the answers, probabilities, latency, and any limit on the number of questions.
Write the findings into this plan under Decisions before step 2.

### 2. Dependencies
Install the packages listed in Decisions with `npx expo install`, and pin `ai`, `@ai-sdk/typesafe-ai`, and `@ai-sdk/mcp` exact. Then run `npx expo-doctor`, tsc, and lint.

### 3. Shared logic (`src/lib/`, plain TS)
- `search/options.ts`: types, amenities with synonyms, pets, vibes, `MIN_PROBABILITY`, and the three answer labels.
- `search/numbers.ts`: `findNumbers(sentence)` → `{ id, value, mention }[]`.
- `search/parse.ts`: the new `Filters` shape and `emptyFilters`. `parse` fills the new fields (pets → `"wanted"`), and `isEmpty` covers them.
- `search/read.ts`: `toFilters(answers, numbers, place)`, which turns Jev's answers into `Filters` (threshold, conflicts, ranges, budget ÷ nights) and returns `{ filters, ignored }`. Pure, so the server and checks can use it.
- `sanity/queries.ts`: the new clauses in `buildStayFilter`. `listQuery`/`semanticQuery` unchanged otherwise.
- Done when a scratch script runs `toFilters` on hand-written answers for the seven Verification sentences and prints the expected filters.

### 4. Server modules (`src/server/search/`)
- `jev.ts`: `readSentence(sentence)` builds the questions from `options.ts` plus `findNumbers`, calls `experimental_decide` with a 5 s abort, and returns the raw answers.
- `context.ts`: `runGroq(query, params)` creates the MCP client, calls `groq_query` in the shape step 1 found, closes the client, and returns parsed `StayCard[]`.
- `auth.ts`: `requireSession(request)` → `verifyToken`, or throws a 401 `Response`.

### 5. Route `src/app/api/search+api.ts`
`POST`:
1. `requireSession`.
2. Validate the body (`text` up to 300 chars or `filters`, plus a `sort` from `SORT_LABELS`).
3. With `text`: fetch the cities (CDN), call `readSentence`, then `toFilters`. If Jev fails, use `parse` (`source: "code"`).
4. Build the query with `semanticQuery`/`listQuery`, then `runGroq`.
5. Return `{ filters, results, source, ignored }`. Context failure → 502 `{ error }`. Every failure is logged with its cause (missing data, Jev's decision, the query, or the code).
Check it with curl: 401 with no token, then a real test session token (Clerk MCP `create_test_session`).

### 6. App
- `use-sanity-query.ts` → `useCachedQuery` plus the `useSanityQuery` wrapper, with no behavior change for the existing callers.
- `hooks.ts`: `useSearchResults(request)` posts to the route with the session token and an 8 s timeout. It handles the local fallback and seeds the cache. It returns `source` too.
- `search-context.tsx`: `submit(text)` stores the query and a pending `{ text }` request. When the response arrives, `filters` are set from it (no revision bump). Refinements send `{ filters, sort }`.
- `search.tsx`: the quick-results line, and the `search_source`/`avoided_count` event properties. `chips.ts`: the avoided, min-price, and bedroom chips. `filters-sheet.tsx`: keeps the fields it doesn't edit.

### 7. Close out
Verification, `## Result`, AGENTS.md updates, and the report.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`, `npx expo export --platform android`. Grep the Android bundle for `TYPESAFE`, `SANITY_ORGANIZATION_TOKEN`, `CLERK_SECRET_KEY`, `@ai-sdk`, and `@clerk/backend`: none should appear.
- Route: 401 without a token or with a junk token. 400 for a bad body. 200 with a test session.
- Realistic sentences through the route. For each, I record Jev's answers with probabilities, the filters, the top 3 results, and the latency. Any miss is explained by cause.
  1. "quiet pet friendly cabin with a hot tub under $300 a night" → cabin, pets, hot tub, max 300, quiet → Lake Arrowhead, then Gatlinburg.
  2. "beach house for 6, no pool, not too lively" → beach, guests 6, pool avoided, lively avoided.
  3. "3 bedroom villa between $200 and $500" → villa, bedrooms 3, min 200, max 500.
  4. "romantic getaway for 2, $900 total for 3 nights" → guests 2, max 300, romantic.
  5. "anything but a cabin, I'm allergic to dogs" → cabins avoided, pets avoided.
  6. "city loft in Austin with wifi and a desk" → city, place Austin, wifi, workspace.
  7. "4 adults and 2 dogs, lake view" → guests 4 (the 2 is `other`), pets, lake view.
- Fallbacks: a bad `TYPESAFE_AI_API_KEY` gives `source: "code"` with results. A bad MCP URL gives 502, and the app shows local results with the quick-results line.
- On the phone (you): search sentence 1, then sentence 2. Toggle "No pool" off, change the sort, open the filter sheet (its count matches the list), and stop the dev server's network briefly to see the fallback line.

## AGENTS.md updates
- **Typed decisions:** replace `experimental_evaluate` with `experimental_decide` + `typeSafeAi.decisionModel('jev-latest')`. Search: one batched call per sentence, a wanted/avoided/not_mentioned choice for each code-owned option (`src/lib/search/options.ts`), a meaning choice for each number code found, `MIN_PROBABILITY` 0.85.
- **Exact constraints / Soft intent:** search runs in `src/app/api/search+api.ts` through the `roam-search` Context endpoint (GROQ mode, `groq_query` called from code, no LLM). Avoided options filter and avoided vibes don't. The ranking text is the wanted vibes. Home, the stay page, and counts stay on the CDN. Note that the "Policy knowledge" endpoint is a different, Knowledge Base mode endpoint.
- **Rules:** amend "values always passed as params". CDN reads use params. Context `groq_query` has no params, so values go in only through `groqLiteral`, which accepts only checked, code-owned values.
- **Rules:** API routes exist now. `@clerk/backend` `verifyToken` comes first, and secret-reading code lives in `src/server/` and is imported only by `+api` files. Replace "There are none yet".
- **App reads:** `useCachedQuery` is the base hook, with `useSanityQuery` and `useSearchResults` on top. Search falls back to `parse` + CDN.
- **Commands:** none.

## Result
Built and checked on the server. Not yet tried on a phone.
- **Changes from the plan (all user-approved or tuning):**
  - `groq_query` has no params, so values are inlined through `groqLiteral` (user's answer).
  - `MIN_PROBABILITY` is 0.85, not 0.6 (step 1 findings).
  - Context is called with one plain JSON-RPC `tools/call` instead of `@ai-sdk/mcp` (user's answer: the MCP client's session setup cost 3–4.5 s per request). `@ai-sdk/mcp` was removed.
  - Refinement responses report `source: "filters"`, so the quick-results line only shows for `code` and `local`.
  - The Clerk check lives in `src/server/auth.ts`, shared by future routes.
  - "Clear all" in the filter sheet now clears every field. Before, it kept type, price, guests, and pets.
- **Readings (through the route, 2026-11-29):** all seven Verification sentences read as expected.
  1. Lake Arrowhead, then Gatlinburg.
  2. Sanibel.
  3. Healdsburg, Malibu, Ojai (min 200, max 500, 3 bedrooms).
  4. 15 stays, max 300 from $900 ÷ 3 nights.
  5. 12 stays, no cabins, no pets.
  6. 0 results.
  7. 0 results ("2 dogs" read as `other`, guests 4).
  - The two empty results are missing data, not Jev or the query. Austin's only city stay has no workspace, and none of the 3 lake-view stays allows pets.
  - Jev's vibe readings vary slightly between runs (sentence 2 gave `quiet` once and `coastal` once). Extra vibes that still pass 0.85: `budget` for price sentences, and `rustic` avoided for "anything but a cabin". Both are ranking words or chips only, never filters.
- **Latency:** 2.8–4.3 s per sentence and about 2.2 s per refinement on a local dev server. Before the JSON-RPC change it was 7–9 s.
- **Fallbacks:**
  - A bad Jev key gives `source: "code"` with the same two hero results.
  - A bad Context URL gives 502, with "Context HTTP 401" logged.
  - The app-side `local` fallback compiles but has only been tried on the server side.
- **Security:**
  - 401 with no token or a junk token. 400 for a bad sort or a body that isn't JSON.
  - Hostile filter values (quotes in place, type, amenities, vibes, guests 1e9) are dropped by `cleanFilters` before any query.
  - The Android bundle has no secret names or values, and no `@ai-sdk`, `@clerk/backend`, `groq_query`, or `src/server`.
- Not done: the on-phone steps, and a production host for the route.
