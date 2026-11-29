# 06 · Content model and seed

Status: done

## Goal
Sanity holds Roam's real content model (stays, hosts, cancellation policies, Roam policies, booking settings), deployed to project `roam` (`2lww1qli`, dataset `production`) with a hosted Studio. A rerunnable seed script fills it with 30 realistic stays with photos. The app keeps using local sample data until the next plan switches it to GROQ.

## Decisions
- **Screens drive the model.** The search card needs photo, title, city and state, rating and review count, two highlights, and price per night (`search.png`, unchanged). The stay detail (`property-details.png`) adds a photo gallery, four highlights, a cancellation card, a host card, and a total price. The user also chose rooms and beds, house rules, and fees.
- **Typed fields for everything guests filter or sort on:** `propertyType`, `location.city`, `location.state`, `pricePerNight`, `maxGuests`, `bedrooms`, `beds`, `bathrooms`, `petsAllowed`, `amenities`, `rating`, `reviewCount`. GROQ filters on these. Embeddings never do.
- **Descriptive text lives on the property** so Dataset Embeddings can see it: `description`, `surroundings`, and `vibe`. Embeddings don't follow references, so no ranking text lives on hosts or policies.
- **Shared documents, referenced from each property:** `host` and `cancellationPolicy`. Roam-wide `policy` documents aren't referenced; the Context endpoint (a later plan) reads them.
- **House rules are a per-property object**, because each stay sets its own times and rules. Their text is shown word for word by policy Q&A later.
- **Fees:** `cleaningFee` is per property. The service fee is one Roam-wide rate in a `bookingSettings` singleton (fixed `_id` `bookingSettings`, the one allowed explicit ID). The total is `nights × pricePerNight + cleaningFee + serviceFee`. The design's "$867 total" for 3 nights assumes no fees, so Modern Cabin is seeded with a $0 cleaning fee. The service fee still applies, so its total won't read $867.
- **Highlights** are 2 to 4 keys picked from the stay's amenities plus `pets`. The card shows the first two, and the detail shows all four. Validation rejects a highlight the stay doesn't have.
- **New amenity keys** for the design's view highlights ("Forest Views"): `forestView`, `mountainView`, `lakeView`, alongside the existing 11. The app's `AMENITY_KEYS`, labels, and icons gain them in the app plan, not here.
- **Rating and review count are typed numbers** on the property. There are no review documents yet.
- **Photos are Sanity image assets** (hotspot on, alt text required), about 5 per stay. The first photo is the cover.
- **IDs:** Sanity generates every `_id` except the singleton. Every seeded document has a required unique `slug`, and the seed upserts by slug. Asset uploads dedupe by file hash. A rerun updates the documents and never duplicates them.
- **Seed runs as** `studio/scripts/seed.ts` via `npx sanity exec scripts/seed.ts --with-user-token` from `studio/`. It uses the user's CLI login, so no write token is needed.
- **Schema source of truth is `studio/schemaTypes/`.** Deploy from `studio/` with `npx sanity deploy` (schema + hosted Studio together), never the MCP's `deploy_schema`/`deploy_studio`, which would create a competing MCP-managed copy. The MCP verifies the schema and runs content queries.
- **Studio dependency:** declare `@sanity/icons` in `studio/package.json`. It's already installed as part of `sanity`, but Sanity's rules require the import to be declared.
- **Slugs for the existing 18 stays** keep their current ids (e.g. `modern-cabin-lake-arrowhead`), so routes like `/stay/modern-cabin-lake-arrowhead` still resolve after the app switches over.

## Out of scope
- The app reading from Sanity: client, GROQ queries, image URL builder, loading and error states, TypeGen. That's the next plan.
- Building the stay detail design, the Dataset Embeddings index, the Context endpoint, and Jev.
- Bookings, availability, dates, and reviews as documents.

## Steps

### 1. Schema files
In `studio/schemaTypes/`, using `defineType`, `defineField`, and `defineArrayMember`, an icon from `@sanity/icons/<Name>` on every type, and no `title` that only repeats `name`:

- `shared/amenities.ts`: `AMENITY_OPTIONS` (14 keys with titles: hotTub, pool, oceanView, fireplace, wifi, kitchen, parking, workspace, ac, firePit, beachAccess, forestView, mountainView, lakeView), `HIGHLIGHT_OPTIONS` (the same plus `pets`), `PROPERTY_TYPES` (cabin, beach, city, villa), and `US_STATES` (two-letter codes).
- `documents/property.ts` (`HomeIcon`), with groups `basics`, `details`, `photos`, `rules`:
  - `title` (string, required, max 60), `slug` (from title, required, unique), `propertyType` (string list, radio, required).
  - `location` object: `city` (string, required) and `state` (string list `US_STATES`, required).
  - `pricePerNight` (number, required, integer, min 1), `cleaningFee` (number, integer, min 0, initial 0).
  - `maxGuests`, `bedrooms`, `beds` (number, required, integer, min 1; bedrooms min 0 for studios), `bathrooms` (number, required, min 0.5, multiple of 0.5).
  - `petsAllowed` (boolean, required, initial false). Kept boolean because the filter is truly yes/no.
  - `amenities` (array of string, list `AMENITY_OPTIONS`, grid layout, unique).
  - `highlights` (array of string, list `HIGHLIGHT_OPTIONS`, min 2, max 4, unique). Custom validation: every key is in `amenities`, or is `pets` with `petsAllowed`.
  - `rating` (number 0–5, precision 1), `reviewCount` (integer, min 0).
  - `description` (text, required, 80–700 chars, with the description noting that ranking reads it), `surroundings` (text: what's nearby, the landscape, noise), `vibe` (array of string, tags layout, 3–8 soft words such as quiet, cozy, secluded; ranking only, never filtering).
  - `photos` (array of image, hotspot, required `alt`, min 1, max 30). The first is the cover.
  - `host` → reference `host` (required), `cancellationPolicy` → reference `cancellationPolicy` (required).
  - `houseRules` object: `checkInTime` and `checkOutTime` (string, `HH:mm` regex), `quietHoursStart` and `quietHoursEnd` (optional, same regex), `smokingAllowed` and `partiesAllowed` (boolean), `additionalRules` (array of text). Pets stay on `petsAllowed`, not duplicated here.
  - Preview: title, `location.city, location.state · $price`, first photo.
- `documents/host.ts` (`UserIcon`): `name` (required), `slug` (required, unique), `photo` (image, hotspot, alt), `isSuperhost` (boolean, initial false), `joinedYear` (integer, 2008 to the current year), `bio` (text, max 400).
- `documents/cancellation-policy.ts` (`CalendarIcon`): `name` (Flexible, Moderate, or Strict; required), `slug`, `headline` (string, e.g. "Free cancellation"), `summary` (string, max 80, the card line, e.g. "Full refund up to 7 days before check-in."), `fullRefundDaysBefore` (integer, min 0), `terms` (text, required: the full wording shown word for word).
- `documents/policy.ts` (`DocumentTextIcon`): `title`, `slug`, `topic` (string list: booking, payments, cancellation, pets, safety, conduct, accessibility, support), `body` (text, required: shown word for word).
- `documents/booking-settings.ts` (`CogIcon`): `serviceFeePercent` (number 0–25, required).
- `index.ts` exports all of them. `sanity.config.ts` gets a `structure.ts` that pins Booking settings as a singleton (no create or delete), then Stays, Hosts, Cancellation policies, and Roam policies.
- Add `@sanity/icons` to `studio/package.json` dependencies (the version already in `node_modules`).

Done when `npx sanity schema validate` passes and `npm run build` succeeds in `studio/`.

### 2. Deploy schema and Studio
From `studio/`, run `npx sanity deploy` (hostname `roam-2lww1qli`; `roam-stays` and `roam-stays-studio` were taken). Confirm with the Sanity MCP: `get_schema` lists `property`, `host`, `cancellationPolicy`, `policy`, and `bookingSettings` with the fields above.

### 3. Seed data
`studio/scripts/seed-data.ts` (plain data) and `studio/scripts/seed.ts` (logic).

- **Content:**
  - 3 cancellation policies: Flexible (1 day), Moderate (7 days, matching the design's "Free cancellation / Full refund up to 7 days before check-in."), and Strict (14 days, then 50%).
  - 10 hosts, including "Alex" (Superhost) for Modern Cabin. Host photos are Unsplash portraits.
  - 6 Roam policies: booking, payments, cancellation, pets, safety, and support. Written as real policy text.
  - `bookingSettings` with a 12% service fee.
  - 30 stays: the 18 in `src/data/properties.ts` (same slug, title, place, price, rating, reviews, guests, pets, amenities, description, and vibe; highlights grow to 4, plus new rooms, fees, surroundings, house rules, host, and policy), plus 12 new ones that fill in the mix. That's about 15 in California and 15 across CO, OR, WA, FL, NY, TX, AZ, UT, NC, TN, and HI. The type split is about 9 cabins, 8 villas, 7 city, and 6 beach. Prices run $95 to $650, guests 2 to 12, and pets about 40% allowed.
  - Descriptions are specific, so search phrases like "quiet pet friendly cabin with a hot tub under $300" return several sensible matches and some clear non-matches.
- **Logic:**
  1. `getCliClient({ apiVersion: '2026-11-01' })` from `sanity/cli`.
  2. Upload each photo URL with `client.assets.upload('image', buffer, { filename, source: { name: 'unsplash', url } })`, cached by URL within the run. A URL that fails to fetch stops the script with a list of every bad URL before anything is written.
  3. Upsert in dependency order (policies, hosts, settings, then properties). For each, look up `*[_type == $type && slug.current == $slug][0]._id`. If found, `patch(id).set(fields)`; if not, `create`. Properties then resolve `host` and `cancellationPolicy` `_ref`s by slug lookup, and image `_key`s are derived from the asset id, so reruns don't churn arrays.
  4. Write in one transaction per document type. Log created, updated, and unchanged counts.
  5. `--dry-run` prints the plan without writing.

Done when the first run creates everything, and a second run reports 0 created with the same document counts.

### 4. Check the content
With the Sanity MCP `query_documents`: 30 properties, 10 hosts, 3 cancellation policies, 6 policies, and 1 bookingSettings. No property is missing a host, policy, or photo. Run `documents_validate` with no errors. Sample GROQ for the hero sentence (`propertyType == "cabin" && petsAllowed && "hotTub" in amenities && pricePerNight <= $max`, with `$max = 300`) returns at least 3 stays.

## Verification
- `npx sanity schema validate` and `npm run build` in `studio/` pass.
- MCP `get_schema` shows all five types.
- The seed run, then a second seed run: counts are identical, and the second run creates 0.
- MCP queries from step 4 pass. The hosted Studio URL opens and shows a stay with its photos, host, and policy.
- Root `npx tsc --noEmit` and `npx expo lint` still pass (the app is untouched).

## AGENTS.md updates
- **Who owns what → Content:** describe the model (property with typed filter fields and on-document ranking text; shared `host`, `cancellationPolicy`, and `policy` docs; `bookingSettings` singleton), the seed command, and upsert by `slug`. Remove "Until the Sanity feature lands" wording only when the app plan ships.
- **Commands:** add `cd studio && npx sanity exec scripts/seed.ts --with-user-token` (seed, safe to rerun) and the deploy command.
- Note the 3 new amenity keys the app must adopt.

## Result
- The schema is deployed from `studio/` with a hosted Studio at https://roam-2lww1qli.sanity.studio (`appId` in `sanity.cli.ts`). The MCP `get_schema` lists all five types.
- The first seed run created 3 cancellation policies, 6 Roam policies, 1 bookingSettings, 10 hosts, 30 stays (9 cabin, 8 villa, 6 beach, 7 city), and 104 image assets. The second run reported 0 created, 0 updated, and everything unchanged. It takes about 4 minutes, because each document is looked up one at a time.
- MCP checks: no drafts, and every stay has a host, a policy, and 5 photos. All 50 documents pass `documents_validate`; the tool can't run custom rules, but the seed checks highlights, description length, and vibe count itself before writing.
- The description minimum was lowered from 120 to 80 characters, so the original Idyllwild copy (115 characters) fits unchanged.
- Hero GROQ (pet-friendly cabin, hot tub, max $300) returns 2 stays, Lake Arrowhead and Gatlinburg, not the 3 planned. The user chose to keep the data as is.
- Interior photos repeat across stays (about 50 interiors for 30 stays). Each stay has its own cover.
