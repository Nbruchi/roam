# 07 · Grounded copy, embeddings, and live content

Status: done

Revision 1 (after the first build, reopens this plan): the app reads Sanity through Sanity's API CDN with plain `fetch`, one shared hook with a session cache, and hand-built image URLs. No `@sanity/client`, `@sanity/image-url`, `@tanstack/react-query`, or `@clerk/backend`, and no search route. Step 8 moves the code that was already built to this design. Steps 1–4 are done and unchanged.

## Goal
Each stay's `description` and `surroundings` are rewritten by Agent Actions from that stay's own facts. Every claim is checked against those facts before anything is published. Dataset Embeddings are on for stays. Home, the stay page, the filter sheet, and Search all read the 30 live stays from Sanity. Search filters exact constraints with GROQ and ranks soft intent with `text::semanticSimilarity()`, both straight from the app through the API CDN. The app has no Sanity or query-cache packages.

## Decisions
- **Facts are the source of truth for copy.** Add `facts` (array of short strings, 3–12, e.g. "cedar hot tub", "5-minute drive to the lake") to `property`. It's seeded from today's hand-written copy. Copy may use only typed fields, `facts`, and `vibe` (tone only, not claims). The old description and surroundings are never passed in, so reruns don't drift. This is a schema change on existing content; the user approved it.
- **Seed vs. generated copy:** the seed sets `description` and `surroundings` only when it creates a stay. A rerun never overwrites generated copy. `facts` and every typed field still upsert as before.
- **Write (changed during build, user-approved):** `client.agent.action.prompt` (`apiVersion: 'vX'`, `format: 'json'`, `temperature: 0.3`) returns `{description, surroundings}`. Generate was dropped because it also reads the source document named by `documentId`, so it would see the old copy. Prompt has no source document: the model sees only a JSON payload of typed fields (type, place, guests, rooms, pets, amenity labels) plus `facts` and `vibe`. The instruction forbids distances, times, numbers, features, or place names not in the payload. The script enforces the schema's length limits.
  - If the AI writes a sentence like "the hot tub sits on the deck" that the facts don't support, the claim check below catches it.
- **Check (both must pass):**
  1. *Code check:* every amenity word the copy mentions (the same regexes as `src/lib/search/parse.ts`) is in `amenities`. No pet words appear when `petsAllowed` is false. Every number in the copy appears in the facts or typed values. Lengths are within the schema limits.
  2. *Claim check:* `client.agent.action.prompt` with `format: 'json'` and `temperature: 0` splits the copy into claims and marks each one `supported` with the fact it comes from.
  - A failing stay is regenerated once, with the unsupported claims named as off-limits, then checked again.
- **Review flow:** every rewrite is written as a draft (`drafts.<id>`: the published doc plus the new copy). Passing stays are published with the Sanity MCP `publish_documents`. Failing stays stay in draft and are listed with their unsupported claims and both versions.
- **Cost:** about 60–70 AI credits (30 generates, 30 checks, and retries). Agent Actions need AI features on for the organization. A `403` stops the script with that message. (These scripts live in `studio/`, which keeps its own `@sanity/client` through `sanity`; this plan's "no packages" rule is about the app.)
- **Embeddings:** `npx sanity datasets embeddings enable production --wait`, with the projection `{_type == "property" => {title, "type": propertyType, "place": location.city + ", " + location.state, description, surroundings, vibe, facts}}`. Other types aren't embedded. Enable after copy is published, so the first build embeds the final text. Embeddings rank and never filter.
- **No Sanity or caching packages in the app (revised).** The first build added `@sanity/client`, `@sanity/image-url`, `@tanstack/react-query`, and `@clerk/backend`. Each was checked and none is needed:
  - `@sanity/client`: the app only sends GET queries with params to the published perspective. The client's extras (429 retry, POST for queries over about 11 KB, live events, mutations, drafts) aren't used, and it pulls in `rxjs`, `get-it`, `eventsource`, and `obug`. A plain `fetch` to `apicdn.sanity.io` with params as `$name=<JSON>` returns 200 for array, number, boolean, and `$text` params, semantic queries included. The friend's airbnb-clone does exactly this. Sanity's React Native guide says the client works there without polyfills, so this is about need, not breakage.
  - `@sanity/image-url`: 0 of 150 photos have a hotspot or crop, so it would only append `?w=&h=&fit=crop&auto=format`. Plain image URLs with those params return 200 `image/webp`.
  - `@tanstack/react-query`: replaced by the shared hook below.
  - `@clerk/backend`: only the search route used it, and that route is removed (see Semantic ranking).
- **Reads:** all reads are GET requests to `https://2lww1qli.apicdn.sanity.io/v2026-11-01/data/query/production` through `sanityQuery(query, params, signal)` in `src/lib/sanity/fetch.ts`: `query`, `perspective=published`, and each param as `$name=<JSON>`, with param names sorted so equal queries make equal URLs. No token, and none ever ships in the app. Project and dataset come from `EXPO_PUBLIC_SANITY_PROJECT_ID` / `EXPO_PUBLIC_SANITY_DATASET` (not secrets; in `.env.example`). It throws `SanityError(status)` for failed responses and "Network error" (status 0) for a failed connection, and lets `AbortError` pass untouched.
  - **What the CDN gives the phone (checked live):** `cache-control: public, max-age=60, s-maxage=60, stale-while-revalidate=15, stale-if-error=3600`. React Native's Android networking ships a 10 MB OkHttp disk cache (`OkHttpClientProvider.kt`), so the same URL within 60 s should be served from disk. Not verified on a phone or in Expo Go, and OkHttp is assumed to ignore `stale-while-revalidate` and `stale-if-error`.
  - **Quota:** every CDN request under 400 counts toward Sanity's API CDN quota, cached at the edge or not. The session cache below also saves quota.
  - **Given up:** the client's automatic POST for queries over about 11 KB. Ours stay under 3 KB.
- **Shared hook (replaces TanStack Query):** `useSanityQuery(query, params, { keepPrevious?, enabled? })` in `src/lib/sanity/use-sanity-query.ts`. The cache key is the request URL itself (sorted params), so equal queries share one entry and one HTTP cache key.
  - Session cache in a module-level store read with `useSyncExternalStore`. React Compiler is on, and a plain `Map` read in render is the pitfall the friend's clone documents; `useSyncExternalStore` subscribes properly, so no mirror state is needed.
  - Fresh for 60 s (the CDN's `max-age`): no request. Older: show cached data immediately and refetch in the background.
  - One in-flight request per key, shared between hooks. Each hook aborts its own request on key change or unmount.
  - One automatic retry after 800 ms on network errors and 5xx. After that, `retry()` is the Try again button.
  - On app foreground (`AppState`), stale entries refetch.
  - At most 50 keys, evicting the oldest, because search keys vary.
  - `keepPrevious` (opt-in): keep showing the last result while a new key loads. Home categories, search results, and the filter-sheet count use it; a stay page never does, because another stay's data would be wrong.
  - Returns `{ data, error, isPending, refreshing, refresh, retry, refreshError }`. A failed refresh keeps the data on screen and sets `refreshError`. A failed first load sets `error`.
- **Semantic ranking is a normal CDN read (revised).** The same filter plus `score(text::semanticSimilarity($text))`, with `$text` = the active soft words joined by a space, so removing a chip changes the ranking too. It only runs for Best match with soft words. A semantic GET with no token already works against the public dataset (checked on `apicdn` and `api`), and the CDN caches it with the same headers. So a Clerk-checked route never protected the quota: anyone with the project ID can run the same query. The quota guard is a Sanity usage alert (user action), not code. There is no search route, and nothing in the app needs `@clerk/backend` until the policy Q&A routes (Jev, Context endpoint) land, which hold secrets and will verify the session.
- **One query builder** (`src/lib/sanity/queries.ts`, plain TS): `buildStayFilter(filters)` returns a GROQ filter string and params. Values are always params; the string only says which clauses apply.
  - type → `propertyType == $type`
  - place → `(location.state == $place || lower(location.city) == lower($place))`
  - price → `pricePerNight <= $maxPrice`
  - guests → `maxGuests >= $guests`
  - pets → `petsAllowed`
  - amenities → `count(amenities[@ in $amenities]) == $amenityCount`
- **Sort:** Best match orders by `_score` when soft words exist, otherwise by rating then review count. Price and Top rated order in GROQ.
- **Identity:** the app's stay `id` is the slug, so routes (`/stay/modern-cabin-lake-arrowhead`) and session saved stays keep working.
- **Images (revised):** GROQ projects `asset->{url, metadata{lqip}}`, `alt`, and `hotspot`. `photoUrl(photo, w, h)` (`src/lib/sanity/image.ts`) returns `${url}?w=&h=&fit=crop&auto=format&q=80`, and adds `crop=focalpoint&fp-x=&fp-y=` from the hotspot when one is set (none are today; `hotspot: true` lets editors set one in Studio). The endpoint accepted the focal-point params (200); not checked visually. A crop rectangle isn't applied, only the focal point. `lqip` is expo-image's blur placeholder.
- **Removed:** `src/data/properties.ts` and the local `matches`/`score` in `src/lib/search/search.ts`. `Sort` and `SORT_LABELS` move to `src/lib/search/sort.ts`. `parse`, `chips`, and `amenities.ts` stay. `AMENITY_KEYS` gains `forestView` (Lucide `Trees`), `mountainView` (`Mountain`), and `lakeView` (`Sailboat`), with labels "Forest Views", "Mountain Views", and "Lake Views". `SearchProvider` gets its known cities from a live `array::unique(...)` query.
- **States:** Home and Search show skeleton cards while loading. Errors show "Couldn't load stays" with Try again (`retry`). A failed pull to refresh keeps the cards and shows a dismissible danger `Alert` ("Couldn't refresh. Showing what we had."). Empty states stay as they are. The stay page shows a skeleton, then the stub, or "This stay isn't available". Pull to refresh on Home and Search.
- **Freshness:** a publish in Studio reaches the app within about a minute. Pull to refresh forces a new request, but the OkHttp cache can still answer it for up to 60 s of the response's age.
- **Stay page stays a stub** (layout unchanged, now live data). The full `property-details.png` build is its own plan.

## Out of scope
- The stay detail design, policy Q&A (Context endpoint, Jev), bookings, and persisted saved stays.
- Hosting API routes for production builds (the policy Q&A plan will need them).
- Offline mode and keeping the cache across launches.
- PostHog events.

## Steps

### 1. `facts` field and seed changes
- `studio/schemaTypes/documents/property.ts`: add `facts` (group `details`, array of string, tags layout off, min 3, max 12, unique, each 3–80 chars). Its description: "Short, checkable facts the copy may use. Generated copy can't say anything that isn't here or in the typed fields."
- `studio/scripts/seed-data.ts`: add `facts` to all 30 stays, taken only from today's description and surroundings.
- `studio/scripts/seed.ts`: add `createOnly` fields (`description`, `surroundings`), which are set on create and ignored when comparing or patching. Validate facts the same way as the other fields.
- Run `npx sanity schema validate`, `npx sanity deploy --schema-required`, then the seed twice. Expected: the first run updates 30, and the second reports everything unchanged.

### 2. Copy script
`studio/scripts/write-copy.ts`, run as `npx sanity exec scripts/write-copy.ts --with-user-token [-- --slug=<slug>] [-- --dry-run]`:
1. Load published stays (or one slug). For each, write with Prompt, then run the code check and the claim check. Rewrite once on failure.
2. Write `drafts.<id>` with the new copy, unless `--dry-run`.
3. Write `studio/scripts/out/copy-report.json` (gitignored) with each slug, pass or fail, unsupported claims, code-check findings, and both old and new copy. Print a summary table.

Done when it runs for one slug in dry-run, then for all 30.

### 3. Review and publish
Read the report. Spot-check 3 passes and every failure by reading the facts next to the copy. Publish the passing drafts with the MCP `publish_documents`. Leave failures in draft and list them for the user.

### 4. Embeddings
Enable with the projection above (`--wait`). Check that `npx sanity datasets embeddings status production` shows `ready`. Try semantic queries with the MCP `query_documents`: "quiet secluded forest cabin" should rank cabins such as Monte Rio, Idyllwild, and Mount Hood near the top, and "lively walkable city loft" should rank city stays near the top. Record the top 5 for each.

### 5. App data layer (final design)
No package installs.
- `src/lib/sanity/fetch.ts`: `sanityQuery<T>(query, params, signal)` and `SanityError`, as in Decisions.
- `src/lib/sanity/image.ts`: `photoUrl(photo, w, h)`.
- `src/lib/sanity/types.ts`: `SanityPhoto` (`alt?`, `asset: {url, metadata?: {lqip?}}`, `hotspot?: {x, y, height, width}`), `StayCard`, and `StayDetail`.
- `src/lib/sanity/queries.ts`: the `STAY_CARD` projection (`"id": slug.current`, title, `"type": propertyType`, city, state, `pricePerNight`, rating, `reviewCount`, `highlights`, and `"photo": photos[0]{alt, hotspot, asset->{url, metadata{lqip}}}`), `buildStayFilter`, `listQuery`, `semanticQuery`, `countQuery`, `STAY_QUERY` (by slug), and `CITIES_QUERY`.
- `src/lib/sanity/use-sanity-query.ts`: the shared hook.
- `src/lib/sanity/hooks.ts`: `useStays(type)`, `useStay(id)`, `useStayCount(filters)`, `useSearchResults(filters, sort)`, and `useCities()`, each a few lines on top of `useSanityQuery`.
- No provider in `src/app/(app)/_layout.tsx`.

### 6. Search from the app
`useSearchResults` runs `semanticQuery(filters, filters.soft.join(" "))` for Best match with soft words, and `listQuery` otherwise, both through `sanityQuery`. There is no API route.

### 7. Screens
- **Home:** `useStays(type)` with `keepPrevious`, so category changes reflow instead of flashing. Skeletons, error, pull to refresh, and the refresh-failed Alert. Entrance animation rules are unchanged.
- **Search:** `useSearchResults` (`keepPrevious`), with result count, sort, chips, and saved state as before, plus skeleton, error, refresh, and the Alert.
- **Filter sheet:** "Show N stays" uses `useStayCount(draft)` (`keepPrevious`).
- **Stay page:** `useStay(id)`, the same stub layout with the Sanity photo, place, rating, highlights, description, and amenities.
- `stay-card.tsx` and `ListingCard` call sites use `StayCard` and `photoUrl`. The three new amenity icons and labels are added. `design-system.tsx` gets a static sample card.

### 8. Rework the first build (Revision 1)
The first build used `@sanity/client`, `@sanity/image-url`, `@tanstack/react-query`, `@clerk/backend`, and `src/app/api/search+api.ts`. Move it to the design above:
1. Add `fetch.ts`, `image.ts`, and `use-sanity-query.ts`. Change the photo projection in `queries.ts` to `asset->{url, metadata{lqip}}` plus `hotspot`, and update `types.ts`.
2. Rebuild `hooks.ts` on the shared hook. Remove the `useAuth` call and the `/api/search` fetch.
3. Update Home, Search, the filter sheet, the stay page, and `stay-card.tsx` to the new return shape and `photoUrl`. Drop each screen's local `pulling` state, and add the refresh-failed Alert.
4. Delete `src/lib/sanity/client.ts`, `src/lib/sanity/query-client.tsx`, and `src/app/api/`. Unwrap `QueryProvider` in `(app)/_layout.tsx`.
5. `npm uninstall @sanity/client @sanity/image-url @tanstack/react-query @clerk/backend`. Keep `CLERK_SECRET_KEY` in `.env.example` for the future routes.
6. Update AGENTS.md as listed below, and fill in the Revision 1 result.

## Verification
- Studio: `tsc`, `eslint`, `schema validate`, and the seed rerun is unchanged.
- Copy: the report shows how many passed and failed. Spot-checks (3 passes, all failures) read against the facts. The MCP shows published passes, no stray drafts for them, and failures still in draft.
- Embeddings: status `ready`, with the two semantic queries' top 5 recorded.
- App: `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android`. `grep` finds none of the four removed packages and no `/api/search` in `src/` or `package.json`, and the Clerk secret isn't in the bundle.
- The hero search (cabin, pets, hot tub, max 300) and a semantic query built with `semanticQuery`, sent through `sanityQuery`, return the same stays as the MCP did: Lake Arrowhead then Gatlinburg, and forest cabins first.
- A photo URL from `photoUrl` loads (200, `image/webp`), with and without a hotspot.
- On the phone (user):
  1. Home: tap Cabins, then All Stays, then Cabins again within a minute. The second visit shows cards instantly with no skeleton.
  2. Search "quiet pet friendly cabin with a hot tub under $300" (2 results, Lake Arrowhead first), go back, and repeat it. The second time is instant.
  3. "quiet secluded forest cabin" ranks forest cabins first.
  4. Airplane mode, then pull to refresh on Home. The cards stay and the "Couldn't refresh" alert shows. Dismiss it, go online, pull again, and it clears.
  5. Open a stay for the first time in airplane mode. It shows "Couldn't load stays" with Try again, which works once back online.
  6. Tapping "Boathouse Cabin on Lake Chelan" (a new stay) opens its page.
  7. Background the app for over a minute, then reopen. Home refreshes quietly.

## AGENTS.md updates
- **Content:** add `facts` as the copy source. `write-copy.ts`, its checks, and the drafts-then-publish flow. The seed only sets copy on create.
- **Data (app reads):** no Sanity or cache packages in the app. `sanityQuery` (`src/lib/sanity/fetch.ts`) does plain GETs to the API CDN, whose `max-age=60` Android's OkHttp cache honors. `useSanityQuery` is the one data hook (60 s session cache via `useSyncExternalStore`, keep-previous opt-in). Images are plain Sanity image URLs through `photoUrl`. The stay id is the slug.
- **Soft intent:** embeddings are queried straight from the app through the CDN. The dataset is public, so anyone with the project ID can run semantic queries; guard the quota with a Sanity usage alert, not a route.
- **Exact constraints:** the shared `buildStayFilter`.
- **Rules:** keep "API routes verify the Clerk session"; note there are no routes yet and `@clerk/backend` comes back with the first one that holds a secret.
- **Data hooks:** never read a module-level `Map` in render; use the store.
- **Commands:** `write-copy.ts`.
- Remove the "Until the Sanity feature lands…local sample data" sentence and the AMENITY_KEYS note.
- Add the Sanity env names to `.env.example`.

## Result
- **Facts:** `facts` is deployed and seeded for all 30 stays (`studio/scripts/seed-facts.ts`). The seed now sets copy only on create; a rerun was unchanged.
- **Copy:** written with Prompt, not Generate (user-approved change; see Decisions). The first run passed all 30: 23 on the first try, 7 after one retry. I read every rewrite against its facts. One is borderline: Asheville's surroundings place the maples in the district rather than at the cottage. All 30 drafts were published with the MCP, and no drafts remain. About 76 AI credits used (60 for the run, 14 for the 7 retries, 2 for the dry run).
- **Embeddings:** ready. "quiet secluded forest cabin" ranks Lake Arrowhead, Idyllwild, Mount Hood, Monte Rio, then Chelan. "lively walkable city loft" ranks West Loop, Silver Lake, Hayes Valley, Capitol Hill, then Austin. The hero filter returns Lake Arrowhead, then Gatlinburg.
- **First build of the app layer (superseded by step 8):** used `@sanity/client`, `@sanity/image-url`, TanStack Query, and a Clerk-checked `/api/search` route. `src/data/properties.ts` and the local search were removed. tsc, lint, and the Android export passed, the Clerk secret was not in the Android bundle, and the route returned `401` for no token and a junk token. It was never run on a phone.
- **Revision 1 (step 8):** built and checked.
  - The app no longer has `@sanity/client`, `@sanity/image-url`, `@tanstack/react-query`, or `@clerk/backend`, and `src/app/api/` is gone. The Android bundle went from 4,759 to 4,276 modules, and the Clerk secret is not in it.
  - New: `fetch.ts` (`sanityQuery`, `SanityError`), `image.ts` (`photoUrl`), `use-sanity-query.ts` (the shared hook; the cache key is the request URL), and `RefreshFailed` in `load-states.tsx`. The five hooks in `hooks.ts` are a few lines each.
  - Checked through the new helper against the live CDN: the hero search returns Lake Arrowhead then Gatlinburg (list and semantic), "quiet secluded forest" ranks Lake Arrowhead, Mount Hood, Idyllwild, Monte Rio, then Chelan, the count is 2, and an unknown slug returns `null`. Equal queries with reordered params make the same URL. Param names are sent as `%24name`, and Sanity accepts that.
  - Photo URLs return 200 `image/webp`. A focal point is honoured: `fp-x` 0.05, 0.5, and 0.95 give different crops (36,260 B, 35,750 B, and 29,798 B), and 0.5 matches the default.
  - Not tried: the app on a phone (the on-device steps in Verification are the user's), OkHttp's 60 s cache on a real device or in Expo Go, and the retry and abort paths of the hook under real network failures.
