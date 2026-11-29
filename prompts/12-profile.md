# 12 · Profile

Status: done

## Goal
Signed-in guests see their profile as in `prompts/assets/profile.png`, edit their name, home city, and photo, see and sign out their other devices, sign out, and delete their account after confirming and reverifying. Everything runs on Clerk from the app; no new server route.

## Decisions
- **Auth layer:** `@clerk/expo` 4.15.1 (checked against installed `.d.ts`): `useUser`, `useClerk().signOut`, `useSession`, `useReverification`. No legacy imports. Every Clerk error becomes copy through `authErrorMessage(e, "profile: <call>")`; non-error dead ends go to `logAuthIssue`.
- **Header data (real only):** avatar `user.imageUrl` (Clerk returns a generated initials image when none is set); name `user.fullName`, else "Roam guest"; city from `user.unsafeMetadata.homeCity` (string, max 60, trimmed), row hidden when unset; badge "Roam Explorer" static for every guest.
- **Stats:** Trips `0` (no bookings yet), Saved = `saved.size` from `SearchProvider` (session-only, as today), Rating `–` with the star until reviews exist.
- **Updates:** name via `user.update({ firstName, lastName })` (`splitName` + `validateName`); city via `user.updateMetadata({ unsafeMetadata: { homeCity } })` (`user.update({ unsafeMetadata })` is deprecated in v4); photo via `user.setProfileImage({ file })`, remove with `{ file: null }`.
- **Photo:** new dependency `expo-image-picker` (`npx expo install`, in Expo Go). `launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true })`, sent as `data:<mimeType ?? image/jpeg>;base64,<base64>`. Library only (no camera, so the config plugin sets `cameraPermission: false`, `microphonePermission: false`). Reject assets over 10 MB (Clerk's limit) with copy.
- **Email:** shown read-only in Personal info. Changing email (add + verify + make primary + reverify) is out of scope.
- **Sessions ("Devices" in Settings):** `user.getSessions()` lists active sessions with `latestActivity` (device type, browser, city/country, `lastActiveAt`); this device is `session.id` from `useSession`, labelled "This device" and not revocable. Others: "Sign out" → `s.revoke()` wrapped in `useReverification`, then refetch. Plus "Sign out of all other devices". Multi-session is off in Clerk, so one session per device; `signOut()` without `sessionId` signs out here.
- **Sign out:** existing flow moved to Settings (capture `signed_out`, `signOut()`; the `(app)` guard redirects to sign-in). Confirm with a native `Alert.alert` (Cancel / Sign out).
- **Account deletion:** client-side. Settings → Delete account → `DeleteAccountSheet`: explains what's lost, guest types `DELETE`, then `useReverification(() => user.delete())`. Hidden (with "Contact support to delete your account") when `user.deleteSelfEnabled` is false. After success: capture `account_deleted` (no properties), `posthog.reset()` via the existing identity bridge, and the `(app)` guard redirects. Cancelled reverification (`isClerkRuntimeError(e) && e.code === "reverification_cancelled"`) is silent.
- **Reverification UI:** Expo has no prebuilt UI, so `onNeedsReverification({ level, complete, cancel })` opens `ReverifySheet`: `session.startVerification({ level })`; if `password` is a supported first factor, show password input (`attemptFirstFactorVerification({ strategy: "password", password })`); otherwise / or via "Email me a code instead", `prepareFirstFactorVerification({ strategy: "email_code", emailAddressId })` then `CodeInput` + `attemptFirstFactorVerification({ strategy: "email_code", code })`. On `status === "complete"` call `complete()`; close calls `cancel()`. Google-only guests get the email code path. One hook, `useSensitiveAction` (`src/lib/auth/reverify.tsx`), shared by revoke and delete.
- **Rows:** Personal info → `/profile/personal-info`; Payment methods and Notifications → `ComingSoonSheet`; Trips → `/trips` tab; Help & support → `PolicySheet` with the `support` policy body word for word; Free cancellation card → headline + summary of the `moderate` cancellation policy (matches the design's copy), opening `PolicySheet` with the `cancellations` policy body. Gear → `/profile/settings`.
- **Routes:** `src/app/(app)/profile/personal-info.tsx` and `src/app/(app)/profile/settings.tsx`, pushed on the `(app)` Stack (header hidden, custom back `IconButton variant="outline" size="nav"`), so the tab bar stays on the tab only.
- **Content reads:** one new CDN query `PROFILE_CONTENT_QUERY` in `queries.ts`: `{ "cancellation": *[_type=="cancellationPolicy" && slug.current=="moderate"][0]{headline, summary}, "policies": *[_type=="policy" && slug.current in ["support","cancellations"]]{title, "slug": slug.current, body} }`, through `useSanityQuery` with loading/error/empty states (card hidden while loading, hidden on error).
- **Analytics:** `profile_updated` with `field` (`name`/`city`/`photo`), `session_revoked`, `signed_out`, `account_deleted`. Never the values.
- **Clerk dashboard:** "Allow users to delete their accounts" must be on (user sees the hidden state otherwise).

### Design mapping (estimated from the image)
- Screen bg `bg-surface`, padding `px-5`; top row: `Wordmark` (existing, ~40px tall) left, gear `IconButton` (56px, `bg-surface-alt`, `Settings` icon) right.
- Profile card: `bg-surface-alt rounded-xl p-4`, avatar 104px round (`bg-highlight-soft` behind), name `text-title` → proposed **`text-profile-name` 26px bold, line-height 1.2**; city `Text caption` + `MapPin` (`inkMuted`, 18); badge pill `bg-lavender-soft rounded-full px-4 py-2`, `Star` filled `primary`, label `Text label`.
- Stats: `rounded-xl border border-line`, three columns split by `border-line` 1px verticals (inset ~12px); value `text-title` bold (Rating with filled `Star` 22), label `Text body` muted.
- Sections "Account" / "Preferences": outer `bg-surface-alt rounded-xl p-2 pt-4`, heading `Text label` → proposed **`text-section` 18px bold**; rows in `ProfileGroup` (white, `rounded-xl`). Rows need an icon tile and inset dividers: extend `ProfileRow` with `tile` (44px `rounded-lg bg-surface-alt`) and `ProfileGroup` with `inset` dividers (start after the tile). Icons: `User`, `CreditCard`, `Briefcase`, `Bell`, `CircleHelp`, `ChevronRight`.
- Free cancellation: existing `PolicyCard` with `FileText`.
- Bottom padding clears the glass tab bar (140, as today).

## Out of scope
Changing email or password, phone, MFA/passkeys, connected accounts, real payment methods and notifications, booking-backed trips and ratings, persisted saved stays, server-side cleanup on deletion (no Roam user data is stored yet), camera capture.

## Steps
### 1. Dependency and tokens
Ask-approved dependency: `npx expo install expo-image-picker`; add the plugin to `app.json` with `photosPermission: "Roam uses your photos to set your profile picture."`, `cameraPermission: false`, `microphonePermission: false`. Add `--text-profile-name` and `--text-section` to `global.css` `@theme` (unitless line heights) and `Text` variants `profileName`, `section`. Extend `ProfileRow` (`tile?: boolean`) and `ProfileGroup` (`inset?: boolean`) without breaking the design-system preview; add both to `src/app/design-system.tsx`. Done: tsc + lint pass.

### 2. Profile data helpers
`src/lib/profile.ts`: `homeCity(user)` (reads and validates `unsafeMetadata.homeCity`), `validateCity`, `deviceLabel(activity)` ("Android · Chrome", "Mobile app" fallback), `lastActiveLabel(date)`. Add `PROFILE_CONTENT_QUERY` to `queries.ts` and `useProfileContent()` to `hooks.ts`. Add the profile Clerk codes to `MESSAGES` in `errors.ts` (`form_param_format_invalid`, `form_password_incorrect` already present, `session_verification_*`/`verification_failed` reuse, image too large).

### 3. Profile tab screen
Rewrite `src/app/(app)/(tabs)/profile.tsx` to the design using the helpers: header, profile card, stats, Account and Preferences groups, cancellation card, `ComingSoonSheet` and `PolicySheet` (new in `src/components/profile/`). Gear and Personal info push the new routes; Trips navigates to the tab. Loading: render with Clerk data (guard `isLoaded`), content card hidden until loaded. Done: matches design on device.

### 4. Personal info
`src/app/(app)/profile/personal-info.tsx`: avatar with "Change photo" / "Remove photo" (Remove only when `user.hasImage`), name and city `Input`s (`showLabel`), email read-only, Save `Button` enabled only when changed and valid. Save runs name then city updates; photo uploads immediately with a spinner over the avatar. Success shows `Alert variant="success"`; errors via `authErrorMessage`. Permission denied → copy pointing to settings. Register the route in `(app)/_layout.tsx`.

### 5. Reverification
`src/lib/auth/reverify.tsx`: `useSensitiveAction(fn)` returning `{ run, sheet }` where `sheet` renders `ReverifySheet` (`src/components/profile/reverify-sheet.tsx`) driven by state from `onNeedsReverification`. Supports password and email code (resend with 30 s cooldown, `validateCode`). Never logs the password or code.

### 6. Settings: devices, sign out, delete
`src/app/(app)/profile/settings.tsx`: "Devices" list (loading skeleton rows, error with retry, refetch on focus), revoke per device and "Sign out of all other devices" through `useSensitiveAction`; "Sign out" with confirm; "Delete account" (danger text) → `DeleteAccountSheet` (`src/components/profile/delete-account-sheet.tsx`) or support copy when `!user.deleteSelfEnabled`. Register the route.

### 7. Close out
tsc, lint, `npx expo export --platform android`; update AGENTS.md; mark `Profile` built in the design-system section.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android` pass.
- Profile tab: compare with `profile.png` on the phone; save a stay on Home, Saved shows 1; city row hidden until set.
- Personal info: change name → header updates; set city "San Francisco, CA" → shows under name; empty name rejected; pick a photo → avatar updates after upload and survives app restart; remove photo → initials image.
- Devices: sign in on a second device (or browser via `create_test_session`), see it listed, revoke it (reverify with password, then again with email code path), the other device is signed out.
- Reverification cancel: close the sheet → nothing happens, no error shown.
- Sign out: confirm → sign-in screen; Back doesn't return.
- Delete: with dashboard toggle off → support copy; on → type DELETE, reverify, account gone (check Clerk `list_users`), app on sign-in screen, PostHog reset. Use a throwaway test account.
- Help & support and Free cancellation open sheets with Sanity text word for word; airplane mode → card hidden, rest of screen works.
- End to end: new sign-up → set name, city, photo → revoke another device → sign out → sign in → data persisted → delete account.

## AGENTS.md updates
- **Auth (Who owns what):** profile edits go through Clerk from the app (`user.update`, `updateMetadata` for `unsafeMetadata.homeCity`, `setProfileImage`); sensitive actions (session revoke, delete) use `useSensitiveAction` (`src/lib/auth/reverify.tsx`) with our own password/email-code sheet, since Expo has no reverification UI. Account deletion is client-side `user.delete()` and needs "Allow users to delete their accounts" on in Clerk.
- **Rules:** Profile sub-screens live in `src/app/(app)/profile/`; replace "Profile is a stub until `profile.png` gets its own plan" with "Profile (`profile.png`, plan 12) is built".
- **Dependencies:** `expo-image-picker` (library only, camera and mic permissions disabled).
- **Design system:** new tokens `text-profile-name`, `text-section`; `ProfileRow tile`, `ProfileGroup inset`.

## Result
Built as planned. Changes from the plan: the delete confirm sheet closes before `user.delete()` runs (two native sheets can't stack), so deletion errors show on Settings; added `Button variant="danger"`; email stays read-only with a support note. Clerk `delete_self` was already on. tsc, lint, and the Android export pass; on-device checks are pending with the user.
