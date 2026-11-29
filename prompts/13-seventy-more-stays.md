# 13 · 70 more stays, photos that match

Status: done

## Goal
Roam has 100 realistic stays (30 today + 70 new) across about 30 US states, each with a photo set that matches its setting: no city shots on a woods cabin, no forest view out of a desert villa. The 30 existing stays are audited and their mismatched photos replaced.

## Decisions
- **Same pipeline as the first 30** (plans 06 and 07): hand-written typed fields, `description`/`surroundings`/`vibe`/`facts` in the seed, then `write-copy.ts` (Agent Actions Prompt, code + claim checks, one retry), then publish only the passes with the MCP `publish_documents`. About 180 AI credits (user approved).
- **Four new stay types** (user request): `apartment`, `unique` (treehouses, yurts, tiny homes, domes, glamping, houseboats), `farm` (farmhouses, ranches, vineyard and barn stays), `lodge` (lake and ski lodges, chalets). The existing 30 keep their types (no retagging). Mix of the 70: 12 cabin, 9 villa, 12 beach, 8 city, 8 apartment, 7 unique, 7 farm, 7 lodge. Totals: 21 cabin, 17 villa, 18 beach, 15 city, 8 apartment, 7 unique, 7 farm, 7 lodge. About 14 states already used (CA, CO, OR, WA, FL, NY, TX, AZ, NC, TN, HI, IL), so the new ones lean on the other states: MT, WY, ID, UT, NV, NM, AK, ME, NH, VT, MA, RI, CT, NJ, PA, VA, SC, GA, LA, AL, MI, MN, WI, OH, KY, MO, DC area (MD), plus more of CA, CO, WA, OR, FL, TX, NC. Prices $79 to $700, guests 2 to 14, pets about 40%, ratings 4.4 to 5.0, review counts 18 to 600, all three cancellation policies, all 10 hosts (hosts keep their bios; new states may need 3 to 5 new hosts, listed in the build).
- **Countries are out.** The schema's `location.state` is a US state list and the app's place matching reads US states. Other countries would change the schema (needs approval once content exists) and the search code. The user's fallback applies: US states only. Raise it again if they want countries as a later plan.
- **Photos: curated Unsplash, scene-tagged.** Each entry in `PHOTOS` gets a `scene` tag: `forest`, `mountain`, `lake`, `desert`, `coast`, `tropical`, `countryside`, `city`, or `neutral` (interior with no window view, or a view that fits any setting). Each stay declares the scenes it allows (a woods cabin: `forest`, `mountain`, `lake`, `neutral`). The seed refuses a stay whose photo has a scene outside its allowed list, so a mismatch is a seed error and not something to catch by eye later.
- **A stay's photo set:** cover and one or two setting shots in the stay's scene, then 2 to 3 neutral or matching interiors (living room, bedroom, kitchen, bath), 5 photos total. Interiors that show a city skyline through the window are tagged `city` and used only by city stays. Interiors with a pool view are `tropical` or `desert`.
- **Sourcing photos:** Firecrawl scrapes Unsplash search pages (`/s/photos/<query>`, the `images` format) for `images.unsplash.com/photo-<id>` ids. Every candidate is downloaded and reviewed on contact sheets (as in plan 06) before it goes into `PHOTOS`. `seed.ts` already HEAD-checks every URL before writing.
- **Facts are the source of truth** for the new copy, written in `seed-facts.ts` (3 to 12 short strings, each checkable, no amenity or pet claim that isn't in the typed fields).
- **Slugs** are `<style>-<place>` like the existing ones, unique, and become the stay's app id.
- **Existing stays:** only `photos` change in the audit (same slugs, so the seed patches them). No copy, price, or typed field changes.
- **Schema change (approved with this plan):** `PROPERTY_TYPES` in `studio/schemaTypes/shared/options.ts` gains the four values, redeployed from `studio/` with `npx sanity deploy --schema-required` (never the MCP deploy). It only widens a list, so no content migrates. Embeddings and Context see the new values with no change.
- **App change:** every type list gains the four: `src/data/stay-types.ts`, `src/components/home/categories.ts` (labels and Lucide icons), `src/lib/search/chips.ts`, the type patterns in `src/lib/search/parse.ts`, and the 4-type `choice` list in `src/lib/search/options.ts` (so Jev reads 8 types). Plural/synonym patterns: apartments/flats/condos, treehouse/yurt/tiny home/dome/glamping, farm/ranch/farmhouse/barn, lodge/chalet. No new dependency. Home's category row must stay usable with 9 chips (scrollable).
- **Amenity keys and vibes are unchanged** (14 and 28); the new types are described through them.

## Out of scope
Countries outside the US, new amenity keys or vibes, retagging the existing 30 stays' types, availability, reviews as documents.

## Steps

### 1. Add the four types
Schema list, deploy, then the app lists above. Done when `npx tsc --noEmit`, `npx expo lint`, and `npx sanity schema validate` pass, `get_schema` (MCP) shows the new values, and a parser check maps "cozy treehouse", "farm stay", "ski lodge", "downtown apartment" to the right types.

### 2. Audit the current 30 and scene-tag the photo library
Read every `PHOTOS` entry (download each, view on contact sheets) and add `scene` to the type: `PHOTOS` values become `[id, alt, scene]`. Add `scenes` (allowed scene list) to `SeedStay`. List which of the 30 stays have a photo outside their scenes and replace those photos with matching ones from the existing pool or new curated ones. Done when `seed.ts --dry-run` passes the new scene check for all 30 and reports only `photos` changes.

### 3. Curate photos for the 70
Add scene-matched photos to `PHOTOS` through Firecrawl search pages: covers per type and scene (forest, mountain, lake, snow, desert, coast, tropical, city exteriors; villas; beach houses; apartments and lofts) and a wider interior pool (living rooms, bedrooms, kitchens, baths, with window views tagged). Every photo is reviewed by eye. Done when each scene has at least 4 covers or settings and each stay type has enough interiors that no single interior appears in more than 5 stays.

### 4. Write the 70 stays
Append to `stays` in `seed-data.ts`, new hosts to `hosts` if needed, and facts to `seed-facts.ts`. Typed fields, hand-written `description`/`surroundings`/`vibe`, highlights picked from the stay's own amenities (and `pets`), house rules with specifics for the place. Descriptions are specific so searches like "quiet pet friendly cabin with a hot tub under $300" and "walkable city loft with a desk" have several sensible matches and clear non-matches. Done when `seed.ts --dry-run` passes its validation (highlights, lengths, facts, unique slugs, scenes) with 100 stays.

### 5. Seed, write copy, publish
1. `cd studio && npx sanity exec scripts/seed.ts --with-user-token`; a rerun must be 0 created, 0 updated.
2. `npx sanity exec scripts/write-copy.ts --with-user-token -- --dry-run`, then the real run for the 70 slugs (existing 30 are skipped: their copy is already published).
3. Read the copy report. Spot-check 3 passes and every failure against the facts. Publish the passes with `publish_documents`; fix failed stays by editing facts and rerunning that slug.
4. Embeddings pick the new stays up automatically (index is on for `production`).

### 6. Check the result
MCP queries for counts (100 stays; type split; states; no drafts left except failures), and the AI search routes with realistic sentences.

## Verification
- `seed.ts --dry-run`: 100 stays valid, scene check passes, no URL fails, second real run reports 0 created and 0 updated.
- MCP `query_documents`: 100 published stays, split 21/17/18/15/8/7/7/7, at least 28 distinct states, every stay has 5 photos, every `host`/`cancellationPolicy` reference resolves, no stray drafts.
- Photo review: a contact sheet per stay type of all new covers and one per stay set for a sample of 15, read by eye against the setting.
- Copy: report counts (pass/fail/retry), spot-checks, published passes.
- Search (CDN and `/api/search` logic): "quiet pet friendly cabin with a hot tub under $300", "lively walkable city loft", "beach house with a pool in Florida", "cozy cabin in Montana", a state with only new stays; results look sensible and rank new stays where they fit.
- On the phone (user): Home categories load 100 stays with no layout problems; open 5 random new stays and swipe the gallery: every photo fits the setting.
- `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform android` pass.
- On the phone (user): Home shows all 8 type categories and each filters correctly; the filter sheet and search chips list the new types; "quiet treehouse for two" finds treehouses.

## AGENTS.md updates
- Content section: the 8 `propertyType` values (and the places in the app that list them); stay count (100), the `scene` tag rule on seed photos, and that the seed refuses a photo outside a stay's allowed scenes.
- Keep the file under 150 lines.

## Result
- **Types:** `apartment`, `unique`, `farm`, `lodge` added to the schema (deployed) and every app type list. The parser maps treehouse, yurt, tiny home, dome, houseboat to `unique`; farm, ranch, barn to `farm`; lodge, chalet to `lodge`; apartment, flat, condo to `apartment`. The 30 original stays keep their types, so "apartment" no longer finds the Brooklyn apartment (still `city`).
- **Stays:** 100 published (21 cabin, 17 villa, 18 beach, 15 city, 8 apartment, 7 unique, 7 farm, 7 lodge), 40 states, 5 photos each, 0 drafts left. The seed reruns with 0 created and 0 updated. Hosts: 5 bios widened to cover the new regions.
- **Photos:** 197 curated photos (subagent via Firecrawl, reviewed on contact sheets), each scene-tagged. `seed.ts` rejects a stay with a photo outside its allowed scenes. The 10 original stays it flagged now have matching photos. Domes, yurts, tiny houses, and houseboats are hand-assigned to unique stays; non-US skylines and houseboats were rejected. Interiors are shared across stays (max 5 to 6 stays per interior).
- **Copy:** `write-copy.ts --slugs` added. 69 passed (48 first try, 21 after the retry); Outer Banks failed twice on a number check ("one of the decks") until its fact named it, then passed. All 70 published.
- **Not done:** countries beyond the US (schema is US states only); phone check of the app.
