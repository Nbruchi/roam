# Roam

Expo React Native rental app. Guests describe a stay in one sentence ("quiet pet friendly cabin with a hot tub under $300 a night") and get ranked stays back. They can also ask booking and policy questions about a stay, answered with exact text from Roam's own content.

This file is the project's memory: it holds every decision that is still true. Plans in `prompts/` are history.

## Commands

~~~bash
npx expo install <package>  # ALWAYS use instead of npm install: resolves SDK-compatible versions
npx expo start              # dev server; the user scans the QR code on their phone (no emulators)
npx expo lint               # lint
npx tsc --noEmit            # type check
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npx eas-cli@latest <cmd>    # EAS builds, submits, and updates (use instead of bare `eas`)
cd studio && npx sanity deploy --schema-required          # deploy schema + hosted Studio
cd studio && npx sanity exec scripts/seed.ts --with-user-token [-- --dry-run]  # seed; safe to rerun
cd studio && npx sanity exec scripts/write-copy.ts --with-user-token [-- --slug=<slug> --dry-run]  # grounded copy -> drafts
~~~

## Expo

- Expo ships breaking changes every SDK release, so don't trust memory. Before touching an Expo, EAS, or React Native API, check the `expo` major version in `package.json` and read `https://docs.expo.dev/versions/v<major>.0.0/`. For anything else, start from https://docs.expo.dev/llms.txt and follow its links.
- Routes live in `src/app/`: every file is a screen and `_layout.tsx` files define navigators. API routes are `src/app/api/*+api.ts`. Keep components, hooks, and utils outside `src/app/`.
- `ios/` and `android/` are generated. Never create or edit them by hand; configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, switch to a development build (an EAS Android development build installed on the user's phone; no local emulator or Android toolchain).

## Who owns what

Each tool has one job. Ask before moving a responsibility to a different tool.

- **Auth:** Clerk is the source of truth (app `roam`, dev instance). The custom screens in `src/app/(auth)/` (sign-up, verify, sign-in) use `@clerk/expo` v4's method-based hooks (`useSignIn`/`useSignUp`, `finalize({ navigate })`; never `@clerk/expo/legacy`). Email + password sign-in. Emailed codes verify sign-ups and new-device sign-ins (`verify?flow=sign-up|sign-in`). Google uses the stable `useSSO` from `@clerk/expo` (then `setActive({ session: createdSessionId })`) with `redirectUrl: ssoRedirectUrl()` (`src/lib/auth/sso-redirect.ts`: `exp://<hostUri>/--/sso-callback` in dev). Never use the default `makeRedirectUri()`: SDK 58 Expo Go reports `executionEnvironment: "bare"` and no launch URL, so it returns `roam://` and the browser hangs. Every return URL must be allowlisted in Clerk (`exp://<dev-server-ip>:8081/--/sso-callback` for Expo Go, `roam://sso-callback` for builds); add a new one with the Clerk MCP when the dev server's IP changes. Instance settings: password min 8, optional first/last name. Change them through the Clerk MCP and keep the app's checks in `src/lib/auth/validate.ts` in sync. Use the Clerk MCP for current Expo patterns.
- **Content:** Sanity project `roam` (`2lww1qli`, dataset `production`, public read), Studio at https://roam-2lww1qli.sanity.studio. The schema's source of truth is `studio/schemaTypes/`, deployed with `npx sanity deploy` from `studio/`. Never use the MCP's `deploy_schema`/`deploy_studio`, which would create a competing MCP-managed schema. Use the MCP to inspect the schema, query and edit content, and run Agent Actions for generated property copy. Model:
  - **`property`** has typed filter fields: `propertyType`, `location.{city,state}`, `pricePerNight`, `cleaningFee`, `maxGuests`, `bedrooms`, `beds`, `bathrooms`, `petsAllowed`, `amenities` (14 keys), and `highlights` (2–4 of its amenities or `pets`; cards show the first two). It also has `rating`, `reviewCount`, and `photos` (Sanity images with alt; the first is the cover). Ranking text lives on the property itself: `description`, `surroundings`, `vibe`, `facts`. House rules are a per-stay object.
  - **Copy:** `facts` (3–12 short strings) is the source of truth for `description`/`surroundings`. `write-copy.ts` writes them with Agent Actions **Prompt** (never Generate: Generate also reads the source document, so it would see the old copy). The model sees only typed fields + `facts` + `vibe`. A code check (amenity/pet/number words, lengths) and a Prompt claim check must both pass (one retry). Results go to drafts plus `studio/scripts/out/copy-report.json`. Publish only the passes, with the MCP `publish_documents`. To change a stay's copy, edit its facts and rerun for that slug.
  - **Shared documents:** `host` and `cancellationPolicy` (referenced by each property), `policy` (Roam-wide, not referenced), and the `bookingSettings` singleton (`_id` `bookingSettings`, `serviceFeePercent`). Total = nights × price + cleaning fee + service fee.
  - Seeded documents are matched by `slug`. `studio/scripts/seed.ts` upserts them and reuses photos by Unsplash id, so reruns change nothing unless the data changed. It sets `description`/`surroundings` only when it creates a stay, so it never overwrites generated copy.
  - **App reads:** no Sanity or query-cache packages in the app (no `@sanity/client`, `@sanity/image-url`, or TanStack Query). `sanityQuery` (`src/lib/sanity/fetch.ts`) does plain GETs to the API CDN, with params as `$name=<JSON>` sorted so equal queries share one URL. The CDN sends `cache-control: max-age=60`, which Android's OkHttp disk cache honors. `useSanityQuery(query, params, options)` (`use-sanity-query.ts`) is the one data hook: 60 s session cache in an external store (`useSyncExternalStore`), cached data shown instantly while a fresh copy loads, one retry, refetch on foreground, `keepPrevious` opt-in. The GROQ lives in `queries.ts` (plain TS), the screens' hooks in `hooks.ts`. Images are plain Sanity image URLs through `photoUrl` (`image.ts`), with the blur placeholder from `asset->metadata.lqip`; only an editor's hotspot is applied, not a crop. A stay's app `id` is its slug. Amenity keys in `src/data/amenities.ts` mirror the schema's 14. `src/lib/search/` (plain TS) parses the sentence into filters in code. `SearchProvider` holds the query, filters, sort, and session-only saved stays.
- **Exact constraints** (price, guests, type, amenities, pets, place): GROQ filters from `buildStayFilter` (`src/lib/sanity/queries.ts`), with values always passed as params.
- **Soft intent** (quiet, cozy, secluded): Dataset Embeddings via `text::semanticSimilarity()` inside `score()`. Embeddings are on for `production` with the projection `{_type == "property" => {title, type, place, description, surroundings, vibe, facts}}`. The app queries them straight from the CDN (Best match with soft words only), ranking by the active soft words. The dataset is public, so anyone with the project ID can run semantic queries; guard the quota with a Sanity usage alert, not a route.
- **Policy knowledge:** a Sanity Context endpoint in Knowledge Base mode. Context endpoints are created in the Dashboard's Context app and read with an organization token (Context Viewer), per https://www.sanity.io/docs/ai/context-migration-guide. One endpoint serves one mode. The Context skill still describes `sanity.agentContext` Studio documents with a project token; that route is deprecated, so don't use it.
- **Typed decisions** (which stay topics and policies answer a question): Jev, called from API routes through the AI SDK's `experimental_evaluate` with the `@ai-sdk/typesafe-ai` provider and `TYPESAFE_AI_API_KEY`. No Vercel AI Gateway. Keep `ai` and `@ai-sdk/typesafe-ai` pinned to exact versions, since the API is experimental.
- **Answer text:** none generated. Answers show the stay's own fields and policy text word for word, with their source. No LLM runs in the app.
- **Analytics:** PostHog, identified through Clerk.

## Rules

- Secret keys (Clerk secret key, TypeSafe key, Sanity organization token, Sanity write token) never reach the app bundle. Use them only in API routes and local scripts such as seeding. Never put them behind `EXPO_PUBLIC_`, which is bundled into the app. Never commit `.env`. Keep variable names, without values, in `.env.example`.
- Sanity Context needs a deployed Studio for the dataset. Redeploy Studio from `studio/` after schema changes.
- Jev is not an agent. It answers typed questions (Choice, Noul, Score) with probabilities. It never writes GROQ, calls tools, or generates text. Code builds queries from its answers.
- Prices, guest counts, and dates are parsed in code. Jev may choose between candidates code found, but never produces the value.
- Embeddings rank, they don't filter, and they only see the document itself (no references). Hard constraints are always GROQ filters, and text that should affect ranking lives on the property document.
- Policy answers show only text from the stay's data and Roam's policies, word for word. If nothing answers the question, say so and point to support.
- API routes verify the Clerk session before doing any work. There are none yet: the first one that holds a secret (policy Q&A: Jev, the Context endpoint) brings back `@clerk/backend` for `verifyToken`. Public reads never need a route.
- Data hooks never read a module-level `Map` during render (React Compiler memoizes it); use an external store through `useSyncExternalStore`, as `useSanityQuery` does.
- Signed-in screens live in `src/app/(app)/`, guarded by `useAuth()` in its layout (check `isLoaded` first). `(auth)` and onboarding redirect signed-in guests to `/home`. Sessions persist through `tokenCache` (`expo-secure-store`). Tabs are `NativeTabs` from `expo-router/native-tabs` (stable in SDK 58) in `src/app/(app)/(tabs)/` (home, search, trips, profile). The stay screen is `src/app/(app)/stay/[id]/index.tsx`; its chat is `stay/[id]/ask.tsx`. Sheets (filters, cancellation, host) are components on `Sheet` (`src/components/ui/sheet.tsx`: @expo/ui `BottomSheet` + `RNHostView`), opened from screen state. Never use `presentation: "formSheet"`: with react-native-screens 4.30 on Android it opens invisibly until a re-layout (software-mansion/react-native-screens#4010), and Expo Go pins that native version. `stay_opened` fires once from the stay screen with `source` (`home`, `search`, or `link`), never from the tap sites. The stay's total is a 3-night sample from `bookingSettings` until dates exist. Clerk errors become guest-facing copy only through `src/lib/auth/errors.ts`. Pass a label (`authErrorMessage(error, "sign-up: password()")`) so the raw error is logged in dev, and log every non-error dead end (unexpected status, missing fields) with `logAuthIssue`. Never fail silently. Changing which sign-up fields Clerk requires breaks sign-up unless the form collects them.
- PostHog failures never block the app. Never send what guests type, tokens, or personal data in events.
- Let Sanity generate document IDs. Model relationships as references.
- Ask before adding a dependency or service, changing the Sanity schema once content exists, or deleting data. Prefer Expo modules over third-party libraries.
- Whenever you need input from the user, ask through your tool's built-in question panel so they pick from options instead of typing. Give two to four clear options with the recommended one first. Fall back to plain text only if no such panel exists.

## How we build features

For a new feature or a change across several files. Small fixes and questions skip this.

1. **Understand.** Read the code involved. Open an earlier plan only if this feature builds directly on it (pick by file name). Read the current docs pages for the APIs you'll use, and load a matching skill if one exists (e.g. the Expo, Clerk, Sanity, Sanity Context, or TypeSafe skills). Don't write version-specific APIs from memory.
2. **Ask.** If a real decision is unclear (scope, visible behavior, data shape), ask in the question panel, batching questions into one round and following up only if the answers raise new ones. Pick defaults for the rest and list them. If a decision in this file looks wrong, raise it instead of changing it.
3. **Plan.** Copy `prompts/TEMPLATE.md` to `prompts/NN-feature-name.md` (next number) and fill it in. The plan must be self-contained, so a fresh session can build it from this file plus the plan alone.
4. **IMPORTANT: stop and wait.** Write no app code until the user approves the plan. Ask for approval in the question panel (approve, or request changes). If they request changes, update the plan and ask again. On approval, set `Status: approved`.
5. **Build** step by step, checking each one. If a step turns out wrong, stop and explain instead of redesigning.
6. **Close out.**
   - Run the plan's Verification and give the report described under Reporting.
   - Add a short `## Result` to the plan and set `Status: done`.
   - Update this file: put each lasting decision in the section it belongs to. Replace or remove rules that are no longer true instead of appending. Keep this file under 150 lines.

## Git and GitHub

Remote: `origin` = https://github.com/Nbruchi/roam.

- **Ask before every commit and every push**, in the question panel, listing the commits (message + files) and what will be pushed. Approval covers only that commit or push.
- Work on `dev`. The repo deletes a PR's head branch when it merges, so `dev` exists on `origin` only from its first push until the merge. Push a new `dev` with `git push -u origin dev`, then `git push origin dev`. Never commit to, push, merge into, or rebase `main`, never force-push, and never open or merge PRs: the user merges `dev` into `main` through a PR on GitHub.
- When the user says they've merged: `git fetch origin --prune`, switch to `main`, and fast-forward it (`git merge --ff-only origin/main`; the only way local `main` moves). Confirm `main` holds everything from `dev` (`git diff origin/main dev` is empty, or `dev` is an ancestor), then `git branch -D dev` (its upstream is gone) and recreate it with `git switch -c dev --no-track origin/main`. If `main` can't fast-forward or is missing anything from `dev`, ask before touching anything. Pushing the new `dev` needs approval like any push.
- One logical change per commit. Usually one per feature plan, with the plan file in the same commit. Stage files by path (no `git add -A`), and run tsc and lint first. Never stage `.env*` files other than `.env.example`.
- Commit messages follow Conventional Commits: `type(scope): summary`. Types: `feat`, `fix`, `refactor`, `style`, `docs`, `chore`, `test`, `perf`, `build`. The summary is imperative, lowercase, at most 72 characters, with no period. After a blank line, the body says what changed and why, wrapped at 72 characters, and names the plan (e.g. `Plan: prompts/04-clerk-auth.md`).

## Design system

- Line heights in `@theme` are unitless ratios (NativeWind multiplies by font size); never px.
- Tokens live in `global.css` `@theme` (NativeWind v5) with a JS mirror in `src/theme/index.ts` for values classes cannot reach (icon color, glass tint). Keep both in sync. Light theme only for now.
- Font: Plus Jakarta Sans, one family per weight (`font-jakarta`, `font-jakarta-medium`, `font-jakarta-semibold`, `font-jakarta-bold`; the `jakarta` names avoid Tailwind's own weight classes), loaded in `src/app/_layout.tsx` with `expo-font` from `assets/fonts/PlusJakartaSans-{Regular,Medium,SemiBold,Bold}.ttf` (relative `require`; the `@/` alias points at `src/`). `metro.config.js` lets `expo-asset`/`expo-font` import the real `react-native`, since NativeWind's wrapper loses `AssetRegistry` and breaks every bundled asset. Never use `fontWeight` with it.
- Icons: `lucide-react-native` through `Icon`. The exception is the native tab bar, which uses SF Symbols and Material Symbols (`sf`/`md`) because NativeTabs can't render Lucide. `GlassTabBar` is preview-only. Shared components are in `src/components/ui/` (import from `@/components/ui`); screens use them and never hardcode colors, sizes, or fonts.
- `Input` `showLabel`/`invalid`/`ref`, `IconButton` `variant="outline"` and size `nav`, `Text` `link` and `fieldLabel` (`text-field-label` token). Use `TextInputInstance` for input refs.
- `src/app/design-system.tsx` is a dev-only preview of every component. Gate or remove it before release.
- Onboarding tokens: `radius-sheet`, `color-scrim`, `text-hero`. Onboarding is the first route (`src/app/index.tsx`), not yet persisted: photos page in a plain `ScrollView` (explicit page height), the sheet is fixed with an SVG curve. Reanimated and third-party views ignore `className`, so size them with `style`. Home (`home.png`) and Search (`search.png`) are built. The stay detail (`property-details.png`, plan 08) is built; Profile is a stub until `profile.png` gets its own plan. "Ask about policies" opens `stay/[id]/ask`: static, no backend. Keyword topics in `src/lib/ask.ts` map to the loaded stay's fields, one answer card per topic with a `Source:` tag, plus a no-answer card pointing to support. Jev + the Context endpoint replace the matching when policy Q&A is built; keep the card builders. `card-scrim` is the photo-card gradient token (RN `experimental_backgroundImage`).
- Brand assets are real: `assets/images/roam-wordmark.svg` (drawn by `Wordmark` from `src/components/onboarding/wordmark-path.ts`; Plus Jakarta Sans ExtraBold outlines, tracking -4.5%, with a single-storey "a" built from the font's "o" plus an "r"-width stem, since the font's own "a" and its alternates are all two-storey) and `assets/images/google.svg` (drawn by `GoogleG`), both through `react-native-svg`.

- Motion follows the expo-animation skill: Reanimated 4 only, `cubicBezier(0.23, 1, 0.32, 1)`/`Easing.bezier(...)` ease-out, and new pressables use `PressableScale` (0.97, 120ms). Tabs never animate, entrances play once, lists reflow with `LinearTransition`, and every animation uses `ReduceMotion.System` (or `useReducedMotion`). Haptics go through `src/lib/haptics.ts`, one per commit.

## Building from designs

Designs are attached in the chat. Screens must match them exactly: layout, spacing, sizes, colors, type, radii, icons, and copy.

- Icons, fonts, and brand images come from `assets/` or the chosen icon library, never recreated from a screenshot. Sample property photos may be remote placeholder images. If an asset is missing, use a marked placeholder and list it.
- Map every color, font, spacing value, and radius to a design-system token. List values with no token in the plan as proposed new tokens instead of hardcoding them. When creating the design system itself, derive the tokens from the designs.
- UI plans describe the design (elements, states, tokens, assets) well enough to build without the image. If building in a new session, ask for the design to be attached again.
- The user tests on a physical Android phone (Expo Go or a development build); Android is the main platform, iOS is secondary. Never open or install an Android or iOS emulator or simulator, and don't use Android Studio, `xcrun`, or `adb`. After building, run tsc, lint, and a bundle check (`npx expo export --platform android`), then give the user the route or deep link (scheme in `app.json`) to open on their phone and ask them to compare it with the design. List every value estimated from an image so they know what to look at.

## Reporting

End every piece of work that changes code (features and fixes, not answers to questions) with this report. Use these headings in this order, and leave out any section that would be empty.

- **Done:** one line on the outcome, then the files changed and what changed in each.
- **Verified:** each check with ✅ or ❌ and its evidence (command output, screenshot). List what wasn't checked as ❌ with the reason. Never mark something ✅ without running it.
- **You need to:** numbered actions only the user can take, such as keys, dashboard settings, manual steps in Sanity, or assets to provide.
- **Test it yourself:** numbered steps to reproduce the result from a fresh start, ending with `Expected:` and what the user should see.
- **Notes:** defaults picked, trade-offs, and anything left for later.

## Checks

- Lint and type check pass before any task is called done.
- Screens that load data handle loading, error, and empty states.
- AI features are tried against realistic inputs, and failures are explained by cause: missing data, the decision Jev made, the query, or the code.