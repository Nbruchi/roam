# 16 · Forgot and change password

Status: done

## Goal
A signed-out guest who forgot their password gets an emailed code, sets a new password, and lands signed in on Home. A signed-in guest changes their password from Settings, or sets one if they signed up with Google.

## Decisions
- **Clerk API (checked against the installed `@clerk/expo` 4.15 types and Clerk's custom-flow guides, Dec 2026):**
  - Forgot: `signIn.create({ identifier: email })` → `signIn.resetPasswordEmailCode.sendCode()` → `verifyCode({ code })` (status becomes `needs_new_password`) → `submitPassword({ password, signOutOfOtherSessions })` → status `complete` → `signIn.finalize({ navigate: afterFinalize(...) })`. Every call returns `{ error }`. Never `@clerk/expo/legacy`.
  - Change: `user.updatePassword({ currentPassword, newPassword, signOutOfOtherSessions })`, wrapped in `useSensitiveAction` (Clerk's guide wraps it in `useReverification`; ours opens the existing `ReverifySheet`).
- **Routes:** `src/app/(auth)/forgot-password.tsx` (email → code → new password, one screen with three steps held in state, so the in-progress `signIn` is never lost to navigation) and `src/app/(app)/profile/password.tsx`. Not reusing `verify.tsx`: its pending check and finalize logic are built for sign-up/new-device codes, and a third flow there would tangle both.
- **Entry points:** "Forgot password?" link on Sign in, right-aligned under the password field (`Text link`), pre-filling the email typed so far (`?email=`). "Change password" (or "Set a password") secondary button with a `KeyRound` icon in Settings → Account, above Sign out, pushing `/profile/password`.
- **Google-only guests (`user.passwordEnabled === false`):** the screen is titled "Set a password", shows new + confirm only, and calls `updatePassword({ newPassword, signOutOfOtherSessions })` without `currentPassword`. Clerk asks for reverification, which the sheet satisfies with an emailed code (it already falls back to `email_code` when the account has no password). Afterwards they can also sign in with email + password.
- **Other devices:** a `Toggle` "Sign out of other devices", on by default, on both the forgot-password final step and the change screen; its value goes to `signOutOfOtherSessions`. After a change with it on, nothing else to do: Settings reloads devices on focus.
- **Validation:** new password uses `validateNewPassword` (min 8, matches the instance); confirm must match ("Passwords don't match."); current password uses `validatePassword`. New must differ from current client-side ("Choose a password different from your current one.").
- **Account enumeration:** if `create`/`sendCode` fails with `form_identifier_not_found`, the forgot screen shows "We couldn't find an account with that email." Clerk's own sign-in already reveals this, and the generic sign-in message ("Email or password is incorrect") stays unchanged. A Google-only email (no `reset_password_email_code` factor in `supportedFirstFactors`) gets "This account signs in with Google. Use Continue with Google on the sign-in screen." instead of a code.
- **Edge statuses after `submitPassword`:** `needs_second_factor` / `needs_client_trust` with an `email_code` second factor → `signIn.mfa.sendEmailCode()` and push the existing `/verify?flow=sign-in` (its pending check already accepts those statuses). Anything else → `logAuthIssue` + fallback copy. `session.currentTask` → handled by `afterFinalize` as today.
- **Codes:** reuse `CodeInput` (auto-submits at 6 digits) and the 30 s resend countdown pattern from `verify.tsx`. Resend calls `resetPasswordEmailCode.sendCode()` again.
- **Errors:** all Clerk errors through `authErrorMessage(error, "<flow>: <call>")`. `form_password_incorrect` maps to "Email or password is incorrect." for sign-in, so the change screen uses a new `passwordErrorMessage(error, where)` in `errors.ts` that returns "Your current password is incorrect." for `form_password_incorrect` and `form_password_validation_failed` and otherwise defers to `authErrorMessage`. Add `form_password_size_in_bytes_exceeded` → "That password is too long." `form_password_pwned` already handled. `isReverificationCancelled` → silent.
- **Analytics (PostHog, no personal data):** `password_reset_requested`, `password_reset_completed` (`{ signed_out_others }`), `password_changed` (`{ kind: "change" | "set", signed_out_others }`).
- **Copy:** Forgot step 1 title "Forgot\npassword?", body "Enter your email and we'll send you a code to reset it."; step 2 "Check your\nemail", "We sent a 6-digit code to {email}."; step 3 "Choose a new\npassword", "Use at least 8 characters." Change screen header "Change password" / "Set a password". Success on change: success `Alert` "Your password was updated." and the form clears.
- **Styling:** forgot-password uses `AuthScreen`, `Input showLabel`, `Button`, `Alert`, `AuthFooter` ("Remembered it?" / "Sign in") exactly like the other auth screens. Change screen uses `ScreenHeader` and the Settings layout (`bg-surface`, `px-5`, `gap-6`). No new tokens or dependencies.
- **No Clerk instance changes:** password reset via email code is on by default when email + password is enabled. Step 1 confirms it with the Clerk MCP (`get_instance_config`) and stops if it isn't.

## Out of scope
- Phone-number reset (`resetPasswordPhoneCode`): the instance has no phone identifier.
- Email-link reset, removing a password, password strength meter.
- A "Forgot your current password?" path from the signed-in screen (guests can sign out and use Forgot password).

## Steps
### 1. Confirm the instance and helpers
Read the Clerk dev instance config (app `roam`, `app_3LgwhqPE24wPC6ZnOfLbFqNk6xK`) for password settings and confirm `reset_password_email_code` is available. In `src/lib/auth/validate.ts` add `validateConfirmPassword(password, confirm)`. In `src/lib/auth/errors.ts` add the new message and `passwordErrorMessage(error, where)`. Done: tsc passes.

### 2. Forgot-password screen
Create `src/app/(auth)/forgot-password.tsx` with steps `email | code | password` per the Decisions (calls, copy, statuses, toggle, resend, enumeration and Google-only handling). Read `email` from params to pre-fill. On mount nothing is sent; Back on step 2/3 returns to step 1 and calls `signIn.reset()`. Done: full reset works on the phone and lands on Home.

### 3. Link from Sign in
In `src/app/(auth)/sign-in.tsx` add the right-aligned "Forgot password?" link under the password input, `router.push({ pathname: "/forgot-password", params: { email } })`. Done: link opens the screen with the email filled.

### 4. Change / set password screen
Create `src/app/(app)/profile/password.tsx`: mode from `user.passwordEnabled`; inputs (current only in change mode, new, confirm) with `secureTextEntry`, `autoComplete` `current-password`/`new-password`; the toggle; submit through `useSensitiveAction((p) => user.updatePassword(p))`; render its `sheet`. After success call `user.reload()` so `passwordEnabled` flips for the set case. Done: change and set both work, wrong current password shows the right message.

### 5. Settings entry
In `src/app/(app)/profile/settings.tsx` add the button in Account above Sign out, label by `user.passwordEnabled`. Done: opens the screen.

### 6. Analytics
Fire the three events at their success points.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android` pass.
- Forgot: unknown email → "couldn't find" message; Google-only email → Google message; wrong code → code error; expired/resend works after countdown; new password < 8 → field error; mismatched confirm → error; pwned password (e.g. `password123`) → breach message; success → Home, signed in. With the toggle on and a second device signed in, that device is signed out.
- Sign in with the new password works; the old one fails.
- Change: wrong current → "current password is incorrect"; same as current → client error; success → success alert; reverify sheet appears if Clerk asks, closing it shows nothing.
- Set (Google account): screen says "Set a password", no current field, emailed-code reverify, then email + password sign-in works.
- PostHog shows the three events with no email or password in properties.

## AGENTS.md updates
- Who owns what → Auth: add the forgot-password flow (`(auth)/forgot-password`, `resetPasswordEmailCode`, `signOutOfOtherSessions` toggle default on) and the change/set screen (`profile/password`, `user.updatePassword` through `useSensitiveAction`; Google-only accounts can set a password).
- Rules → mention `profile/password` beside `personal-info`/`settings`.

## Result
Built as planned. New: `src/app/(auth)/forgot-password.tsx`, `src/app/(app)/profile/password.tsx`, `src/components/auth/sign-out-others-toggle.tsx`. Changed: Sign in (link), Settings (button), `(app)/_layout.tsx` (route), `AuthScreen` (optional `onBack` so Back on the code/password steps returns to the email step and calls `signIn.reset()`), `errors.ts` (`passwordErrorMessage`, `form_password_size_in_bytes_exceeded`), `validate.ts` (`validateConfirmPassword`). tsc, lint, and the Android export pass; the on-device flows in Verification are for the user to run.
