# 08 · Stay details

Status: done

Design: `prompts/assets/property-details.png` (attach again if building in a new session).

## Goal
Guests open a stay and see the full detail screen from the design, on live Sanity data: photo gallery, title, rating, highlights, house rules, cancellation policy, host, and a price bar. "Book this stay" shows a coming-soon message. Opening a stay is tracked in PostHog.

## Design (elements, states, tokens)
Replaces the stub in `src/app/(app)/stay/[id].tsx`. Layout top to bottom:
- **Gallery** (full width, ~4:5 aspect, estimated): horizontal paging `ScrollView` of `stay.photos` (expo-image, lqip placeholder, `photoUrl`). Overlay buttons: back (left), share + heart (right), all white circular `IconButton variant="outline"` size `nav`. Counter pill bottom-right, "1 / N" (`bg-ink/…` dark pill, white text; proposed token `color-pill-scrim` unless `card-scrim`/`scrim` fits).
- **Sheet** overlapping the photo bottom with top radius (`radius-sheet`-like, estimated 24–40px).
- **Title row:** title (`heading`, 2 lines max) left; rating chip right (star `primary` fill, rating `label`, `(reviewCount)` caption, `bg-surface-alt` `rounded-lg`).
- **Location:** `MapPin` + "City, ST" (caption/body).
- **Highlights row:** `stay.highlights` (2–4) as icon over label, equally spaced (`amenityTag` icons/labels), hairline divider below.
- **Ask about policies** `PolicyCard` (chat icon, "Ask about policies", "Cancellation, house rules, pets, check-in and more.") opens the House rules sheet.
- **Cancellation** `PolicyCard` (document icon): `cancellationPolicy.headline` / `summary`; opens the Cancellation sheet.
- **Host row:** avatar (host photo, circle ~56px), "Hosted by {name}", Superhost badge line (only when `isSuperhost`; otherwise "Joined {year}" if present), chevron. Not tappable beyond the chevron look: no host screen exists, so the row is static (no chevron) unless the user wants otherwise.
- **Price bar** (fixed bottom, white, top radius, safe-area padding): "$price / night" (`title`), "$total total" caption muted, and the primary yellow "Book this stay" `Button` (pill). Tap shows an `Alert`-style coming-soon message ("Booking is coming soon.") above the bar, auto-dismiss ~3 s, plus a light haptic via `src/lib/haptics.ts`.
- States: loading skeleton (gallery + title lines), error with retry + back (existing `LoadError`), not found (existing copy).
- Existing overview content not in the design (description, full amenity list) is dropped from this screen, except they stay in the data query for the sheets/Ask card later. Open question for the user at review: add them below the host row?

## Decisions
- "Ask about policies" opens the **House rules sheet** (no Q&A yet). Q&A (Jev + Context endpoint + API route) is a later plan.
- Total is a **3-night sample**: `3 × pricePerNight + cleaningFee + round(nights × price × serviceFeePercent / 100)`, from the `bookingSettings` singleton; caption reads "$X total for 3 nights" (design says "total"; the label avoids passing as a real quote). Computed in plain TS in `src/lib/booking/total.ts`; rounding to whole dollars.
- Cancellation card opens a **sheet with the full `terms`** word for word, plus `fullRefundDaysBefore`.
- **`stay_opened` moves to the detail screen**: fires once per mount when the stay has loaded, props `{ stay_id, source }`. `source` comes from a `source` route param (`home`, `search`; absent means `link`). Remove the two tap-site captures in `home.tsx` and `search.tsx` and pass `source` in the push params. No titles or personal data in the event.
- Heart uses `SearchProvider`'s session-only `saved` set and `toggleSaved` (fires existing `saved_stay_updated`). Share uses RN `Share.share` with title + city (no deep link URL yet; `roam://stay/<id>` is acceptable as the message).
- Sheets are `formSheet` routes in `src/app/(app)/`: `stay/[id]/house-rules` and `stay/[id]/cancellation`, same options as `filters` (detent ~0.6, grabber, radius 40). Route group change: `stay/[id].tsx` becomes `stay/[id]/index.tsx`.
- Data: extend `STAY_QUERY` in `queries.ts` (no schema change, no new dependency): `photos[]`, `"host": host->{name, isSuperhost, joinedYear, "photo": photo${PHOTO}}`, `cleaningFee`, `houseRules`, `"cancellation": cancellationPolicy->{headline, summary, fullRefundDaysBefore, terms}`, and a second query `BOOKING_SETTINGS_QUERY` (`*[_id == "bookingSettings"][0]{serviceFeePercent}`) via `useSanityQuery`. Types in `types.ts`.
- House rules render exactly the stored values: check-in/out times, quiet hours (when set), smoking and parties allowed/not allowed, then `additionalRules` verbatim. Times show as stored 24-hour strings formatted with a tiny helper (15:00 to 3:00 PM); no other rewording.

## Out of scope
Booking flow, dates and guest pickers, real totals, host profile screen, policy Q&A, reviews list, map, description/amenities section (unless added at review), persisted saved stays.

## Steps
### 1. Data layer
Extend `STAY_QUERY`, add `BOOKING_SETTINGS_QUERY`, `StayDetail` types, `useBookingSettings` hook, `src/lib/booking/total.ts` (+ time formatter). Done: tsc passes; stay screen stub still renders.

### 2. Screen shell, gallery, header
Move to `stay/[id]/index.tsx`; build gallery with pager, counter, back/share/heart, title, rating, location, highlights; loading/error/not-found states. Done: matches the top half of the design on phone.

### 3. Policy cards, host, price bar
Ask-about-policies and cancellation `PolicyCard`s, host row, fixed price bar, coming-soon message with haptic. Done: bottom half matches the design.

### 4. Sheets
`house-rules` and `cancellation` formSheet routes registered in `(app)/_layout.tsx`, with loading/error/empty states reading the same cached `useStay`. Done: both open from their cards and show Sanity text word for word.

### 5. Tracking
Add `stay_opened` on the detail screen (once per mount after load), pass `source` from Home/Search, remove old captures. Done: one event per open.

### 6. Close out
tsc, lint, `npx expo export --platform android`, report with estimated values list.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android` pass.
- On phone: open a stay from Home and from Search; compare with the design; swipe gallery (counter updates); heart toggles; share opens the sheet; both policy cards open their sheets with Sanity text; Book shows the coming-soon message and nothing else happens.
- Stay with no host / no cancellation policy / no optional rule fields renders without crashing.
- PostHog: one `stay_opened` per open with correct `stay_id` and `source` (check via PostHog MCP/live events); none on back navigation to the list.
- Airplane mode: cached stay still opens; uncached shows the error state with retry.

## AGENTS.md updates
Design system: stay detail is built (replace "stay detail is a stub"). Analytics: `stay_opened` is fired from the detail screen with `source`. Sanity app reads: note the 3-night sample total from `bookingSettings`. Routing: `stay/[id]` is a folder with `house-rules` and `cancellation` sheets.

## Result
Built as planned. Description and amenity list are not on the screen (not in the design). Host row is static. Gallery height is 0.9 x width (estimated). Checked: tsc, lint, Android bundle export, live Sanity data. Not yet checked on a phone.

### Follow-up: sheets
Native `formSheet` routes rendered invisibly on Android (react-native-screens 4.30, #4010: the sheet's postponed enter transition waits for an insets callback that never arrives). Traced with temporary logs: the sheet was pushed, mounted, laid out on screen, and answered drags, but no enter transition ever ran. All sheets, including Filters, are now `Sheet` components (@expo/ui `BottomSheet`). Added a host sheet (photo, Superhost, hosting since, bio). The stay screen is back in the `(app)` stack.
