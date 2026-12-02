# 14 · Persistent saved stays

Status: done (on-device checks pending)

## Goal
A guest's saved stays survive app restarts, sign-out/sign-in, and other devices, and the guest can open a Saved list from Profile to see and unsave them.

## Decisions
- **Storage: Clerk `user.unsafeMetadata.savedStays`** (array of stay slugs, newest first). Chosen over `privateMetadata` + route, a private Sanity dataset, Neon Postgres, and device-only storage because it adds no service or dependency, syncs across devices, and works without a deployed API server (production has none yet). It is private to the user (Frontend API: only the signed-in user; Backend API: us). Property content stays in Sanity; no user data touches the public dataset.
- Written from the app with `user.updateMetadata({ unsafeMetadata: { savedStays } })` (top-level merge, so `homeCity` is kept; confirm in current Clerk docs before building). Never `user.update({ unsafeMetadata })`.
- The value is untrusted input: on read, keep only strings matching `^[a-z0-9-]{1,96}$`, dedupe, cap at `MAX_SAVED = 200` (100 stays × ~24 bytes ≈ 2.5 KB of Clerk's 8 KB metadata limit). Saving past the cap is refused with copy ("You can save up to 200 stays. Remove one to save another.").
- Saved state moves out of `SearchProvider` into its own `SavedStaysProvider` (`src/lib/saved/`), mounted in `src/app/(app)/_layout.tsx` next to `SearchProvider`. Screens read it with `useSavedStays()`. All storage code lives in that folder so a later move to a database changes one file.
- Optimistic: a tap updates the UI at once. Writes are debounced (400 ms) and serialized; rapid taps send one write of the latest list. While a write is pending, local state wins; otherwise the list follows `user.unsafeMetadata` (so a change from another device shows after Clerk refreshes the user).
- A failed write keeps the local list, retries once after 2 s, then marks the list unsynced and retries on the next toggle or when the app returns to the foreground. The raw error is logged in dev through `authErrorMessage(error, "saved: updateMetadata()")`; the Saved screen shows a caption "Couldn't sync your saved stays. We'll keep trying." while unsynced. No revert, no blocking alert.
- `toggleSaved(id)` owns the side effects now duplicated at tap sites: `lightImpact()` on save and the `saved_stay_updated` event (`action`, `stay_id`; unchanged properties).
- **Saved list screen** at `src/app/(app)/profile/saved.tsx` (`/profile/saved`), pushed over the tabs like the other profile screens. Opened by tapping the Profile "Saved" stat (stat becomes a pressable with `accessibilityRole="button"`, hint "Opens your saved stays"). No design exists, so it reuses existing parts: `ScreenHeader title="Saved"`, `ListingCard` rows (same props as Search), `ListingSkeleton`, `LoadError`, `RefreshFailed`, existing tokens only.
- Saved cards come from the CDN with a new `SAVED_STAYS_QUERY` (`*[_type == "property" && slug.current in $ids && !(_id in path("drafts.**"))]{STAY_CARD_FIELDS}`) through `useSanityQuery(..., { keepPrevious: true })`, ordered in code by saved order (newest first). Slugs no longer in Sanity are hidden, not deleted from metadata.
- Unsaving on the Saved screen removes the row with the existing `ROW_OUT` exit and `LinearTransition` reflow (`ReduceMotion.System`), no entrance animation on reflow.
- States: loading → 3 `ListingSkeleton`s; error with nothing cached → `LoadError` with retry; empty → title "No saved stays yet", body "Tap the heart on any stay to keep it here.", `Button` "Explore stays" → `router.navigate("/home")`.
- Opening a stay from Saved passes `source: "saved"`; `stay_opened` gains that source value.
- Profile "Saved" count = number of valid saved slugs.

## Out of scope
- Device cache for instant hearts before Clerk loads the user (Clerk restores the session first; revisit if hearts visibly pop in).
- Pruning slugs of deleted stays, collections/lists, notes, sharing.
- Hearts on Home cards (Home has none today).
- A database for user data (planned when Trips/bookings need one).

## Steps
### 1. Saved stays store
Create `src/lib/saved/saved-stays.ts` (plain TS: `MAX_SAVED`, `SLUG_PATTERN`, `readSavedStays(user): string[]`, `toggleId(list, id): { list, refused? }` with newest-first insert) and `src/lib/saved/saved-provider.tsx` (`SavedStaysProvider`, `useSavedStays()` returning `{ ids, saved: Set<string>, toggleSaved, unsynced }`). Implement the debounce, serialized write, retry, foreground retry (`AppState`), and the side effects from Decisions. Mount the provider in `src/app/(app)/_layout.tsx`. Done: tsc passes; nothing uses it yet.

### 2. Switch screens to the store
Remove `saved`/`toggleSaved` from `src/lib/search/search-context.tsx`. Update `src/app/(app)/(tabs)/search.tsx`, `src/app/(app)/stay/[id]/index.tsx`, and `src/app/(app)/(tabs)/profile.tsx` to `useSavedStays()`, deleting their inline haptic/PostHog calls. Done: hearts work as before and survive a reload of the app.

### 3. Saved screen
Add `SAVED_STAYS_QUERY` to `src/lib/sanity/queries.ts`, `useSavedStayCards(ids)` to `src/lib/sanity/hooks.ts` (disabled when `ids` is empty), `src/app/(app)/profile/saved.tsx`, and its `Stack.Screen` in the `(app)` layout. Make the Profile Saved stat open it. Show the refused-save copy where `toggleSaved` reports it (inline `Alert` on the stay screen and Search is enough: reuse `Alert` from `@/components/ui`). Done: list, empty, loading, error, and unsynced states render.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android` pass.
- Unit-check `readSavedStays` against: missing field, non-array, mixed types, bad slugs, duplicates, 250 entries (→ 200).
- On the phone (Expo Go): save 3 stays from Search and the stay screen → Profile shows 3 → force-quit and reopen → still 3, same hearts.
- Sign out and back in → still saved. Check in the Clerk MCP (`get_user`) that `unsafeMetadata` holds `savedStays` and `homeCity` is unchanged.
- Tap a heart 6 times fast → one final state, Clerk shows the matching list.
- Airplane mode: unsave a stay → UI updates, Saved screen shows the unsynced caption; reconnect and foreground → caption clears and Clerk matches.
- Saved screen: newest first, unsave removes the row with reflow, last one removed shows the empty state, "Explore stays" goes to Home, tapping a row opens the stay (`stay_opened` source `saved`).
- End to end: save on the phone, then `get_user` in the Clerk MCP shows the slug; edit `savedStays` through the Clerk MCP, foreground the app → the list follows.

## AGENTS.md updates
- **Who owns what:** add "**User data:** private per-user data lives in Clerk `unsafeMetadata` until a database exists: `homeCity`, `savedStays` (slugs, newest first, validated on read, max 200). Never in Sanity." Replace "and session-only saved stays" in the App reads bullet; `SavedStaysProvider`/`useSavedStays` (`src/lib/saved/`) owns saved state, writes, haptic, and `saved_stay_updated`.
- **Rules:** `stay_opened` sources become `home`, `search`, `saved`, or `link`.
- **Design system:** Profile list adds `profile/saved` (opened from the Saved stat).

## Result
Built as planned: `src/lib/saved/` (parser + provider), call sites moved off `SearchProvider`, `SAVED_STAYS_QUERY` + `useSavedStayCards`, `/profile/saved`, pressable Saved stat. tsc, lint, Android export, and parser checks pass. One deviation: the 200-stay limit shows a native `Alert.alert` from the provider instead of an inline `Alert` on each screen (one place, works on every screen; unreachable with 100 stays). Phone checks (restart, sign-out, airplane mode, Clerk array replace) are still to run.
