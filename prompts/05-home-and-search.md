# 05 · Home, search, and native tabs

Status: done

## Goal
Signed-in guests land on a Home screen that matches `prompts/assets/home.png` and is built from realistic local sample data. Typing one sentence and submitting it opens the Search tab, which matches `prompts/assets/search.png`.
- Search shows the constraints code read from the sentence as toggleable chips, a result count, a sort menu, and ranked stay cards.
- A filter sheet edits the same constraints.
- Native tabs (Home, Search, Trips, Profile) replace the stub Home, and tapping a stay opens a detail stub.
- Motion is subtle: press feedback, a one-time entrance, list reflow, and one haptic per commit.

## Decisions
### Navigation
- **Tabs:** `NativeTabs` from `expo-router/unstable-native-tabs` (user choice).
  - On Android this is the Material 3 bottom bar, not the floating glass capsule from the designs (accepted).
  - Styling: `indicatorColor` = primary (the yellow active pill), icon and label color = ink, `backgroundColor` = surface, `labelVisibilityMode="labeled"`, and `tintColor` = ink on iOS.
  - Icons are SF Symbols plus Material Symbols, since NativeTabs can't render Lucide: Home `house.fill`/`home`, Search `magnifyingglass`/`search`, Trips `calendar`/`calendar_month`, Profile `person`/`person`.
  - Check prop names against `node_modules/expo-router/build/native-tabs/types.d.ts` (SDK 58).
  - `GlassTabBar` stays only in the design-system preview.
- **Routes:**
  - `(app)/_layout.tsx` keeps the Clerk guard, wraps children in `SearchProvider`, and renders a `Stack` (`headerShown: false`).
  - `(app)/(tabs)/_layout.tsx` holds NativeTabs, with tab screens `home.tsx` (moved, URL stays `/home`), `search.tsx`, `trips.tsx`, and `profile.tsx`.
  - Stacked above the tabs: `(app)/stay/[id].tsx` (default push) and `(app)/filters.tsx` (`presentation: "formSheet"`, `sheetAllowedDetents: [0.85]`, `sheetGrabberVisible: true`, `sheetCornerRadius` = 40 to match `radius-sheet`).

### Data (local, temporary)
Sanity still owns content, and a later feature replaces this with GROQ.
- `src/data/properties.ts` holds 16 stays: 10 in California and 6 elsewhere (Colorado, Oregon, Florida, New York, Texas, Arizona), across cabin, beach, city, and villa.
- The four stays from the designs are included verbatim:
  - Modern Cabin with Hot Tub · Lake Arrowhead, CA · 4.9 (342) · $289 · Hot Tub, Pet Friendly
  - Oceanview Villa with Private Pool · Malibu, CA · 4.8 (128) · $412 · Pool, Ocean View
  - A-Frame in the Redwoods · Monte Rio, CA · 4.9 (96) · $236 · Fireplace, Pet Friendly
  - Designer Home in Wine Country · Healdsburg, CA · 4.7 (201) · $348 (the price is cut off in the design, so this one is invented)
- Fields: `id`, `title`, `type` (cabin | beach | city | villa), `city`, `state` (two letters), `pricePerNight`, `rating`, `reviews`, `maxGuests`, `petsAllowed`, `amenities` (keys: hotTub, pool, oceanView, fireplace, wifi, kitchen, parking, workspace, ac, firePit, beachAccess), `highlights` (the 2 tags shown on cards, amenity keys or `"pets"`), `vibe` (soft words: quiet, cozy, secluded, romantic, lively, family…), `description` (2 sentences), and `imageUrl`.
- Photos are Unsplash placeholder URLs (`?w=1200&q=80`), each checked to return 200.
- `src/data/amenities.ts` maps each key to a label and a Lucide icon: Hot Tub `Bath`, Pet Friendly `PawPrint`, Pool `WavesLadder`, Ocean View `Waves`, Fireplace `Flame`, Wi-Fi `Wifi`, Kitchen `CookingPot`, Parking `SquareParking`, Workspace `Laptop`, A/C `AirVent`, Fire pit `FlameKindling`, Beach access `Umbrella`.
  - The design draws a Wi-Fi glyph for Pool and a mountain for Ocean View. Those look like design slips, so the icons above match the labels instead. Check this on device.

### Local search
`src/lib/search/` holds plain functions with no React. Hard constraints filter and soft words only rank, mirroring the future GROQ + embeddings split.
- `Filters` = `{ type?, place?, maxPrice?, guests?, pets?, amenities: AmenityKey[], soft: string[] }`.
- `parse(text)` reads:
  - Price: "under/below/less than/max/up to $300", "$300 a night", "300/night".
  - Guests: "for 4", "4 guests/people/adults".
  - Type: cabin(s); beach/beachfront/coast; city/apartment/loft/downtown; villa(s).
  - Place: "in California" or "in CA". This matches state names and codes, plus city names found in the data.
  - Pets: pet(s), pet friendly, dog(s), cat(s).
  - Amenities: synonyms per key, such as "hot tub"/"jacuzzi"/"spa" → hotTub and "ocean view"/"sea view" → oceanView.
  - Soft words: whatever remains, minus stopwords.
- `search(stays, filters, sort)`:
  - Filters by every hard constraint.
  - Scores by soft-word hits (vibe ×3, title ×2, description ×1) plus rating ×0.1.
  - Sort `best` uses the score, then rating. The other sorts are `priceLow`, `priceHigh`, and `rating`.
- `SearchProvider` (`src/lib/search/search-context.tsx`) holds `query`, `filters`, `sort`, and the session-only `saved: Set<id>`. Its actions are `submit(text)` (sets the query and `filters = parse(text)`), `setFilters`, `setSort`, and `toggleSaved`. Home, Search, and the filter sheet share it.
  - Saved hearts reset when the app restarts, since there's no backend for them yet.

### Home (`home.png`, about 1.745 px per pt)
- **Layout:** a `ScrollView` on `bg-surface` with `px-5`. Top padding is `insets.top + 16`.
- **Header row:** `Wordmark height={36}` on the left. On the right, an 88pt avatar from Clerk `user.imageUrl` (expo-image) on a `bg-highlight-soft` circle.
- **Greeting:** "Hey, {firstName} 👋", or "Hey there 👋" with no name. It uses `font-jakarta-semibold text-title text-ink-muted`, 16pt below the header.
- **Hero row:** "Find your next stay" in `Text variant="hero"`, `flex-1`, two lines. On the right, a 64×84pt search button (`rounded-xl`, `bg-surface-alt`, Lucide `Search` 26) that navigates to `/search?focus=1`.
- **Prompt bar** (`src/components/home/prompt-bar.tsx`): 60pt tall, `rounded-full`, `bg-lavender`, `pl-5 pr-2`, 20pt below the hero.
  - Lucide `Sparkles` 22 on the left.
  - A `TextInput` (`font-jakarta-medium text-body text-ink`) whose ink-colored placeholder reads "quiet pet friendly cabin with hot tub", as in the design.
  - A 48pt white circle with `ArrowUpRight` 24 on the right.
  - Submitting (arrow or keyboard) calls `submit(text)`, or submits the placeholder sentence if the field is empty. It then runs `router.navigate("/search")` and clears the field.
- **Category chips:** `Chip variant="category"` in a wrapping row with `gap-3`. The chips are All Stays `House`, Cabins `TreePine`, Beach `Waves`, City `Building2`, and Villas `TreePalm` (or `Palmtree`). They filter the Home cards locally, and All Stays is the default.
- **Stay card** (`src/components/home/stay-card.tsx`): full width, `aspect-[4/3]`, `rounded-xl`, cards 20pt apart.
  - The photo fills the card.
  - A bottom scrim fades from transparent to `card-scrim` over the lower 55%, using RN `experimental_backgroundImage` `linear-gradient`. If that doesn't render on Android, it falls back to a flat strip.
  - A white rating pill sits at the top right (filled `Star` 18 and a bold `text-title` rating).
  - At the bottom left: a white `MapPin` with "City, ST" in `font-jakarta-medium text-body text-white`, and the title in `font-jakarta-bold text-heading text-white` (at most 2 lines, `max-w-[70%]`).
  - At the bottom right: a 56pt white circle with `ChevronRight`. The card and the chevron both open `/stay/[id]`.

### Search (`search.png`)
- **Layout:** `px-5`. Top padding is `insets.top + 12`.
- **Top row** (`gap-3`):
  - Back: `IconButton` `ChevronLeft`, size `md` (56), `bordered={false}`. It runs `router.navigate("/home")`.
  - Search field: the existing `Input` with icon `Search`, `className="flex-1 rounded-full border-transparent"`, label "Search stays", and the value from `query`. `trailing` is a `SlidersHorizontal` 24 pressable that pushes `/filters`. Submitting calls `submit(text)`, and `autoFocus` is on when `focus=1`.
- **Chips:** a horizontal `ScrollView` row of `Chip variant="filter"`, 16pt below.
  - First, one selected (lavender) chip per active constraint, in this order: type, place, price ("Under $300"), guests ("4 guests"), pets ("Pet Friendly"), each amenity, then each soft word with a capital first letter ("Quiet").
  - Then unselected suggestion chips that aren't already active: Under $300, Pet Friendly, Quiet, Hot Tub.
  - Tapping a selected chip removes that constraint. Tapping a suggestion adds it. The query text doesn't change.
  - With the design's query "Cabins in California", this renders as Cabins, California, Under $300, Pet Friendly, Quiet. The design shows only Cabins of the first two, so the place chip is an addition. It's shown because place is a real filter the guest needs to be able to remove.
- **Result row:** "{n} stays" (`font-jakarta text-body text-ink`) on the left. On the right, "Sort by **{Best match}**" with `ChevronDown` 20, opening an `@expo/ui` `Menu` (Best match, Price: low to high, Price: high to low, Top rated). If `Menu` isn't usable in Expo Go on SDK 58, it falls back to a small `formSheet` list.
- **Results:** a list of `ListingCard`s, 16pt apart. `ListingCard` changes to match the design:
  - The heart moves from the photo to the top right of the text column: `IconButton` size `nav` (48), filled `surface-alt`, `bordered={false}`, filled red when saved.
  - The title is `title`, at most 2 lines, with padding on the right for the heart.
  - Tags come from `highlights`.
  - The price row reads "$289" in `title` plus "/ night" in `caption`.
  - `ListingCard` keeps `onToggleSaved` optional and hides the heart without it.
- **States:**
  - No query and no filters: every stay, sorted by best match.
  - No results: "No stays match all of that" plus "Try removing a filter, such as the price.", with a "Clear filters" secondary Button. This is the real cause, since hard constraints filter.
  - Loading and error don't apply, because the search is synchronous and local. A Sanity fetch will need them later.

### Filter sheet (`filters.tsx`, not designed, built from existing components)
- Title "Filters" (`heading`).
- Sections (`label` headings):
  - Type: category chips plus "Any".
  - Max price: filter chips Any / $150 / $300 / $500.
  - Guests: existing `Stepper`, 1–12, where 1 means any.
  - Pets: existing `Toggle` "Pet friendly".
  - Amenities: wrapping filter chips for every amenity key.
- The sheet edits a draft copy of `filters`.
- Footer: "Clear all" (secondary) and "Show {n} stays" (primary, live count from `search`). The primary button applies the draft and dismisses. Dismissing without applying discards the draft.
- Check `Toggle`/`Stepper` props in `src/components/ui/toggle.tsx` before use.

### Other screens
- **Stay detail stub** (`stay/[id].tsx`, marked as a stub; `property-details.png` is its own later plan):
  - The photo (`aspect-[4/3]`) with an outline back `IconButton` overlaid.
  - Then the title, location, rating, price, highlight `Tag`s, and description.
  - An unknown id shows "This stay isn't available".
- **Trips:** an empty state ("No trips yet" + "Stays you book will show up here.").
- **Profile:** avatar, name, email, and the existing Sign out button and error `Alert`, moved from Home. `profile.png` is its own later plan.

### Animation
Follows the expo-animation skill gate. It uses Reanimated 4 (installed), `.get()`/`.set()`, `cubicBezier(0.23, 1, 0.32, 1)` for CSS transitions, and `Easing.bezier(0.23, 1, 0.32, 1)` for builders.
- **Press feedback** (feedback, tens per day): a new `src/components/ui/pressable-scale.tsx` scales to 0.97 over 120ms with a CSS transition on transform. It's used for stay cards, the prompt arrow, the hero search button, and the chevron. Existing `Chip`, `IconButton`, and `ListingCard` keep `active:opacity`.
- **Home entrance** (preventing a jarring change, once per app session, since the tab stays mounted): `FadeInDown.duration(250)` staggered 40ms over the header, greeting and hero, prompt bar, chips, and the first 2 cards. Builders are memoized, and nothing below the fold uses `entering`.
- **List reflow** (spatial consistency) when a Home category changes, a Search chip toggles, filters are applied, or the sort changes. Lists are plain mapped lists, not virtualized. Items use `layout={LinearTransition.duration(200)}`, `entering={FadeIn.duration(200)}`, and `exiting={FadeOut.duration(150)}`.
- **New search results** (state indication): when `query` changes, the first 5 rows play `FadeInDown.duration(250)` staggered 40ms. Rows are keyed by `query + id`.
- **Chips:** selection changes color instantly, with no animation.
- **Heart:** the fill changes instantly. An existing IconButton press gives the feedback.
- **Native for free:** filter sheet presentation (`formSheet`), detail push (native stack), and tabs (no animation).
- **Reduced motion:** builders use `.reduceMotion(ReduceMotion.System)`. `PressableScale` swaps the scale for opacity 0.85 when `useReducedMotion()` is true.
- **Haptics** (`expo-haptics`, approved): `selectionAsync()` on a Home category change or a Search chip toggle, and `impactAsync(Light)` on a search submit, saving a heart, or applying filters. Each fires in the same handler as its visual change, once per action, with errors ignored.
- No gestures, so `GestureHandlerRootView` isn't needed.

### Dependencies and tokens
- New dependency: `npx expo install expo-haptics` (in Expo Go). `@expo/ui` is already installed.
- New token: `--color-card-scrim: rgba(11, 11, 26, 0.72)`, mirrored in `colors.cardScrim`.
- Estimated sizes are used as arbitrary values and listed in the report: the hero search button `h-[84px]` and the avatar `size-[88px]`.
- The avatar circle uses the existing `highlight-soft`. The design's circle is a deeper yellow (about `#FAD98C`), so this is estimated.
- White text uses Tailwind's built-in `text-white`.

## Out of scope
- Sanity content, GROQ, embeddings, and Jev.
- Booking, persisted saved stays, and Trips data.
- The property-details and profile designs, which get their own plans.
- Date pickers, PostHog events, persisting onboarding, and a custom floating tab bar.

## Steps
### 1. Dependency, tokens, data
`npx expo install expo-haptics`. Add the token to `global.css` and `src/theme/index.ts`. Create `src/data/properties.ts` and `src/data/amenities.ts`, and check every image URL returns 200. Done when tsc passes.

### 2. Local search
Create `src/lib/search/parse.ts`, `search.ts`, and `filters.ts` (the chip labels and builder, and add/remove helpers). Run a throwaway scratchpad script, not committed, on these inputs:
- "quiet pet friendly cabin with a hot tub under $300 a night"
- "Cabins in California"
- "beach villa for 6 with pool"
- "cozy loft downtown"
- "cabin under $50"
- "romantic"

Expected: correct `Filters` for each, cabins in CA for the second, and no results for $50.

### 3. Search context, tabs, route moves
Create `search-context.tsx`. Add `(tabs)/_layout.tsx` (NativeTabs) and move `home.tsx` into it. Turn `(app)/_layout.tsx` into a Stack with the provider and the `filters` formSheet. Add `trips.tsx`, `profile.tsx` (sign out moves here), and placeholder `search.tsx`. Confirm `/home` and the auth redirects still work. Bundle check.

### 4. Shared components
Add `PressableScale` (exported from `@/components/ui`), `stay-card.tsx`, `prompt-bar.tsx`, and the `ListingCard` redesign. Add them to `design-system.tsx`.

### 5. Home screen
Build it as described.

### 6. Search screen and sort menu
Build them as described, including the chip add/remove logic and every state. Read the @expo/ui `Menu` docs for SDK 58 before using it.

### 7. Filter sheet
Build `filters.tsx` as described.

### 8. Stay detail stub
Build `stay/[id].tsx` as described.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform android` pass, and the step 2 script gives the expected output.
- On the phone (Expo Go), signed in:
  1. Home matches `home.png`. The entrance plays once and doesn't replay after you switch tabs.
  2. The native tab bar has a yellow active indicator, and tab switches don't slide.
  3. Tap Cabins on Home → only cabins show, with a smooth reflow and one tick.
  4. Type "Cabins in California" and press the arrow → Search matches `search.png`. Chips show Cabins and California (selected), then Under $300, Pet Friendly, Quiet. Results are CA cabins with a count.
  5. Tap Under $300 → it turns lavender, and stays over $300 leave smoothly. Tap it again → they come back.
  6. Sort → Price: low to high → the list reorders.
  7. Tap the sliders → the sheet opens. Turn on Pets and pick Hot Tub → "Show N stays" updates live. Apply → the chips and results match. Swipe the sheet down without applying → nothing changes.
  8. "cabin under $50" → the no-results state. Clear filters → results come back.
  9. Tap a heart → it fills red. Restart the app → it resets (session-only, expected).
  10. Tap a card → the detail stub opens. Back returns to the same scroll position. The back arrow on Search → Home.
  11. Profile → Sign out → Sign in.
  12. Turn on "Remove animations" in Android settings → no entrance, reflow, or scale, and presses still dim.
- The report lists every value estimated from the images.

## AGENTS.md updates
- **Who owns what → Content:** `src/data/properties.ts` is temporary local sample data. `src/lib/search/` parses hard constraints (including place) in code and ranks by soft words, mirroring the GROQ/embeddings split. `SearchProvider` holds the query, filters, sort, and session-only saved stays. The Sanity feature replaces the data and search functions.
- **Design system:**
  - NativeTabs owns the tab bar with SF/Material symbols; this is the exception to "icons through Lucide".
  - `GlassTabBar` is preview-only.
  - Use `PressableScale` for new pressables.
  - The `ListingCard` heart sits in the text column.
  - `card-scrim` is a new token.
  - Home is no longer a stub.
- **Routes:** tab screens live in `src/app/(app)/(tabs)/`. Stacked screens and sheets (`stay/[id]`, `filters`) live in `src/app/(app)/`.
- **Animation:** follow the expo-animation skill. There's no tab animation, entrances play once, and every animation handles reduced motion.

## Result
Built as planned, with these differences:
- NativeTabs is imported from the stable `expo-router/native-tabs` (SDK 58).
- The sort menu uses `MenuView` from `@expo/ui/community/menu`, since 58.0.27 has no universal `Menu`.
- Amenity labels are split from their icons so `src/lib/search` stays free of React Native.
- There are 18 stays (12 in California): 6 cabins, 5 villas, 4 city, 3 beach. The photos were checked by eye on a contact sheet.
- The search check script passed for all inputs.
- tsc, lint, and the Android export pass. The on-device checks (Verification 1–12) are still waiting on the user.
