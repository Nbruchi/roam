# 15 · Booking flow

Status: done

## Goal
A signed-in guest picks dates and guests for a stay, sees the server's final price, pays with Stripe's PaymentSheet, and gets a confirmed booking that shows in Trips. A booking row exists only after Stripe has authorized the payment, and two guests can never hold the same night.

## Decisions
- **Data store:** Neon Postgres, now branded Lakebase Postgres on Neon (new project `roam`, branch `dev` for development). Neon has no built-in Stripe data sync. Its Stripe Projects integration only provisions databases from the Stripe CLI, so it doesn't change this design, and the link between Stripe and Neon is our own webhook and `fulfillPayment`. Bookings, checkouts, and Stripe event ids live there, keyed by Clerk user id. Sanity stays content-only; Clerk metadata keeps `homeCity`/`savedStays` (moving them is out of scope).
- **Double-booking guarantee:** a Postgres exclusion constraint on `bookings` (`stay_slug =`, `daterange(check_in, check_out, '[)') &&`) for live statuses. `[)` lets one guest check out the day the next checks in. Holds are a UX guard; the constraint is the guarantee.
- **Payment:** Stripe PaymentIntent with `capture_method: "manual"` and `automatic_payment_methods` (Stripe only offers methods that support manual capture: cards, Link). Authorize → `fulfillPayment` writes the booking → capture. If the booking can't be written (dates taken), the PaymentIntent is cancelled and the guest is never charged.
- **Stripe integration shape (checked against Stripe's docs and implementation planner, Dec 2026):** PaymentSheet with a **deferred intent** and **server-side confirmation**, which is Stripe's current recommended mobile flow. The sheet opens with `intentConfiguration` (amount, `USD`, `CaptureMethod.Manual`) and no PaymentIntent yet. When the guest taps Pay, `confirmationTokenConfirmHandler` sends the ConfirmationToken id to `/api/checkout`, which places the hold and **creates and confirms** the PaymentIntent in one call (`confirmation_token`, `confirm: true`). It returns the client secret to `intentCreationCallback`, so the sheet can finish 3-D Secure. ConfirmationTokens replace the legacy PaymentMethod handler (Stripe's default for new integrations). Effects: no PaymentIntent or date hold exists for guests who open the sheet and leave, holds last seconds instead of minutes, and the server checks price and availability at the moment of payment. Stripe recommends Checkout Sessions for the web; for native apps it recommends PaymentSheet on PaymentIntents, which is what this uses.
- **Price authority:** the server computes the price in integer cents from Sanity's live API (`api.sanity.io`, not the CDN, so a price edit applies at once) plus `bookingSettings.serviceFeePercent`. Total = nights × price + cleaning fee + round(nightly subtotal × fee% / 100). The app's numbers are display only. The PaymentIntent amount comes from the stored checkout, and the webhook rejects any mismatch.
- **Currency:** USD. Sanity prices are whole dollars; stored and charged as cents.
- **Availability:** a stay is free unless a live booking or an unexpired hold covers the night. Code-owned rules (`src/lib/booking/rules.ts`): 1–30 nights, check-in from tomorrow (UTC) to 365 days out, guests 1..`maxGuests`. No schema change.
- **Hold:** created at Pay, lasts 15 minutes (covers a 3-D Secure challenge). Lazy expiry (no cron): expired holds are marked when the next checkout for that stay runs. A newer checkout by the same user cancels their older open ones (and their PaymentIntents).
- **Price drift:** the sheet's amount comes from `/api/quote`. `/api/checkout` re-prices, and if the total differs from the `expectedTotalCents` the app sent, it returns `409 price_changed` without touching Stripe. The app shows the new total and the guest taps Pay again.
- **Stripe customer:** none for now (no saved cards). Stripe's docs pair PaymentSheet with Customer + CustomerSession for saved cards; that comes in a later plan. PaymentIntent `metadata` carries `checkoutId`, `userId`, `staySlug`; no names or emails. `allowsDelayedPaymentMethods: false`.
- **Stripe test mode only.** Keys: `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` (public), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `DATABASE_URL` (server only).
- **Hosting:** dev only. API routes run on the Expo dev server; the webhook reaches it through `stripe listen --forward-to http://localhost:8081/api/stripe/webhook`. Server code is written for both Node and EAS Hosting (Cloudflare Workers): `stripe` with its fetch HTTP client and `constructEventAsync`, `@neondatabase/serverless` (no Node-only drivers), so deployment later is config, not a rewrite.
- **Reconciliation:** the checkout status route re-reads the PaymentIntent from Stripe and runs the same idempotent `fulfillPayment` the webhook runs, so a missed or late webhook can't strand a paid guest.
- **App stores:** lodging is a real-world service, so Stripe (not in-app purchase) is allowed on Play and the App Store.
- **New dependencies:** `@stripe/stripe-react-native` (via `npx expo install`; included in Expo Go for SDK 58, recommended 0.81.0), `stripe` (server), `@neondatabase/serverless` (server). Approving this plan approves these three and the Neon project.
- **No design attached:** the booking screen and Trips list are built from existing components and tokens. Attach designs before build if you want them matched.

## Out of scope
Deploying the server (EAS Hosting, `origin`, live webhook endpoint, live keys), cancellations and refunds, host payouts/Stripe Connect, taxes, saved cards and Stripe customers, Google Pay/Apple Pay (need a development build), host-blocked dates, booking edits, receipts/emails beyond Stripe's own, rate limiting, moving saved stays to Postgres.

## Architecture

```
App (Expo Go)                      API routes (src/app/api, dev server)           Neon          Stripe
stay/[id]/book ──GET /api/availability──▶ live bookings + holds ────────────────▶ read
               ──POST /api/quote────────▶ rules + Sanity API price ──────────────▶ read
initPaymentSheet(intentConfiguration: amount, USD, Manual)     (no PaymentIntent yet)
presentPaymentSheet → guest taps Pay → ConfirmationToken ─────────────────────────────────── (Stripe SDK)
confirmationTokenConfirmHandler
               ──POST /api/checkout {…, expectedTotalCents, confirmationTokenId}
                                      lock stay, re-price, check, insert hold ──▶ write
                                      create + confirm PI (manual, token) ─────────────────────▶ authorize
                                      requires_capture → fulfillPayment inline (below)
               ◀── { checkoutId, clientSecret } → intentCreationCallback (sheet runs 3DS if needed)
               ──GET /api/checkout/:id (poll until confirmed / conflict / failed)
                                    /api/stripe/webhook ◀── amount_capturable_updated / succeeded / failed
                                      verify signature → fulfillPayment (idempotent backstop)
fulfillPayment: insert booking (constraint) ─────────────────────────────────────▶ write ──capture──▶
                conflict → cancel PI, checkout = conflict                                ──cancel───▶
                payment_intent.succeeded → booking confirmed
Trips ─────────GET /api/bookings────────▶ user's bookings ───────────────────────▶ read
```

### Tables (`db/migrations/0001_bookings.sql`)
- `checkouts`: `id uuid`, `user_id`, `stay_slug`, `stay_title`, `check_in date`, `check_out date`, `guests`, `nights` (generated), `price_per_night_cents`, `cleaning_fee_cents`, `service_fee_cents`, `total_cents`, `currency`, `payment_intent_id unique`, `status` (`open` | `paid` | `failed` | `expired` | `conflict` | `superseded`), `expires_at`, `created_at`. Check `check_out > check_in`.
- `bookings`: `id uuid`, `checkout_id unique → checkouts`, `user_id`, `stay_slug`, `stay_title`, `check_in`, `check_out`, `guests`, `total_cents`, `currency`, `payment_intent_id unique not null`, `status` (`capturing` | `confirmed` | `cancelled`), `created_at`, `confirmed_at`. `exclude using gist (stay_slug with =, daterange(check_in, check_out, '[)') with &&) where (status in ('capturing','confirmed'))` (needs `btree_gist`).
- `stripe_events`: `id text primary key`, `type`, `received_at` (dedupes webhook deliveries).
- Indexes: `bookings(user_id, check_in)`, `checkouts(stay_slug, status, expires_at)`.

### Routes (all JSON; all but the webhook call `requireSession`)
- `GET /api/availability?stay=<slug>` → `{ unavailable: { start, end }[] }` for the next 365 days (live bookings + unexpired open holds by others). Dates only, no guest data.
- `POST /api/quote` `{ stay, checkIn, checkOut, guests }` → `{ quote }` or `422 { reason }` (rule broken) / `409 { reason: "unavailable" }`. No writes.
- `POST /api/checkout` `{ stay, checkIn, checkOut, guests, expectedTotalCents, confirmationTokenId }` (called only from the sheet's confirm handler) → in one transaction: `pg_advisory_xact_lock(hashtext(stay))`, expire stale holds, supersede the user's older open checkouts, check overlap, price (mismatch → `409 price_changed`), insert checkout. Then `paymentIntents.create({ amount, currency: "usd", capture_method: "manual", automatic_payment_methods: { enabled: true }, confirmation_token, confirm: true, metadata })` with idempotency key `checkout-<id>`, and store its id. Outcomes: `requires_capture` → run `fulfillPayment` inline; `requires_action` → leave it to the sheet and the webhook; Stripe card error → checkout `failed`, hold released, `402 { reason: "declined", message }` (Stripe's decline message is safe to show). Returns `{ checkoutId, clientSecret }`. The client secret goes only to `intentCreationCallback`; it is never logged or stored by the app.
- `GET /api/checkout/[id]` → `{ status, bookingId? }`. Owner only. Reconciles with Stripe when the checkout is `open` and the PaymentIntent is `requires_capture` or `succeeded`.
- `GET /api/bookings` → the user's bookings, upcoming first.
- `POST /api/stripe/webhook` → raw body via `request.text()`, `stripe.webhooks.constructEventAsync(body, signature, STRIPE_WEBHOOK_SECRET)`; 400 on a bad signature. Records the event id first (duplicate → 200, no work). Handles `payment_intent.amount_capturable_updated` and `payment_intent.succeeded` (both call `fulfillPayment`), `payment_intent.payment_failed` and `payment_intent.canceled` (checkout `failed`, booking `cancelled` if any). Always re-reads the PaymentIntent from Stripe rather than trusting the event snapshot.

### `fulfillPayment(paymentIntentId)` (idempotent, `src/server/booking/fulfill.ts`)
1. Retrieve the PaymentIntent. Load the checkout by `metadata.checkoutId`; require matching `payment_intent_id`, `amount === total_cents`, `currency`.
2. `requires_capture`: insert the booking as `capturing` (`on conflict (payment_intent_id) do nothing`). Exclusion violation → cancel the PaymentIntent, checkout `conflict`. Otherwise checkout `paid`, then `capture` (idempotency key `capture-<pi>`). Capture failure → booking `cancelled`, cancel the PaymentIntent.
3. `succeeded`: booking `confirmed`, `confirmed_at = now()` (insert first if step 2 never ran).
4. Anything else: no change.

## Steps

### 1. Neon project and schema
Create the Neon project `roam` (Neon MCP) with a `dev` branch. Write `db/migrations/0001_bookings.sql` (tables, constraint, indexes above) and apply it to `dev` with the MCP. Add `DATABASE_URL` (dev branch, pooled) to `.env.local` and the name to `.env.example`. Done when the MCP's table description shows all three tables and inserting two overlapping live bookings for one stay fails with the exclusion error, while back-to-back dates succeed (test rows deleted after).

### 2. Shared pricing and rules
Turn `src/lib/booking/total.ts` into `priceStay({ pricePerNight, cleaningFee, serviceFeePercent, nights })` returning cents per line and the total (keep `sampleTotal` for the stay screen's 3-night sample, built on it). Add `src/lib/booking/rules.ts`: `MIN_NIGHTS 1`, `MAX_NIGHTS 30`, `MAX_DAYS_AHEAD 365`, `HOLD_MINUTES 15`, `validateStayRequest(...)` returning a reason or the parsed dates. Dates are `YYYY-MM-DD` strings compared as UTC calendar days; no `Date` with times crosses the wire. Done when tsc passes and a small table of cases (0 nights, 31 nights, past check-in, too many guests, valid) gives the expected reasons in a scratch run.

### 3. Server modules
Install `stripe` and `@neondatabase/serverless` with `npx expo install` (ask first per AGENTS if anything differs from the plan). Add under `src/server/booking/`: `db.ts` with two helpers, per Neon's current driver docs (driver 1.x, checked Dec 2026): `sql` = `neon(DATABASE_URL)` over HTTP for single reads (availability, bookings, status; tagged templates or `sql.query`, since 1.x rejects plain calls), and `withTransaction(fn)`, which creates a `Pool` **inside the request**, runs `BEGIN … COMMIT/ROLLBACK` on one client, and always calls `pool.end()` in `finally`. Workers WebSockets can't outlive a request, so there is no module-level pool. Node 26 has a built-in `WebSocket`, so no `ws` package. Wrap HTTP reads in one retry for transient connection drops. `stripe.ts` (`new Stripe(STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() })`, pinned API version), `stay.ts` (fetch title, `pricePerNight`, `cleaningFee`, `maxGuests` and `serviceFeePercent` from Sanity's live API with params; add a `cdn: false` option to the shared fetch helper rather than a second client), `availability.ts`, `checkout.ts`, `fulfill.ts`. Each reads secrets and is imported only by `+api` files. Done when tsc and lint pass.

### 4. API routes
Add `src/app/api/availability+api.ts`, `quote+api.ts`, `checkout+api.ts`, `checkout/[id]+api.ts`, `bookings+api.ts`, `stripe/webhook+api.ts` as specified above. Bodies are validated by hand (unknown keys dropped, slugs matched against Sanity, numbers range-checked); errors are `{ error, reason }` with 401/404/409/422/500. Never log card data, client secrets, or tokens. Done when, with `stripe listen` running, a scripted run (signed-in test session token) of quote → checkout produces a `confirmed` booking and a captured PaymentIntent, and a second checkout for overlapping dates returns 409. The script makes its ConfirmationToken with the test helper `POST /v1/test_helpers/confirmation_tokens` (`payment_method: pm_card_visa`).

### 5. Stripe in the app
`npx expo install @stripe/stripe-react-native`. Mount `StripeProvider` in `src/app/(app)/_layout.tsx` with `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `urlScheme` = `Linking.createURL("/--/")` in Expo Go, `Linking.createURL("")` in builds (per Expo's Stripe page). No config plugin yet (no Google/Apple Pay). Done when the app still opens in Expo Go and the bundle check passes.

### 6. Booking screen
Add `src/app/(app)/stay/[id]/book.tsx`, opened by "Book this stay" (replacing the coming-soon alert). Contents: stay title and cover, a month calendar built from existing components (`src/components/booking/calendar.tsx`: unavailable nights struck through and untappable, range selection, past days disabled), a guest stepper (1..`maxGuests`), and a price breakdown from `/api/quote` (nights × price, cleaning fee, service fee, total) shown with "Final price confirmed by Roam". Button "Confirm and pay $X": `initPaymentSheet({ merchantDisplayName: "Roam", returnURL, allowsDelayedPaymentMethods: false, intentConfiguration: { mode: { amount: quote.totalCents, currencyCode: "USD", captureMethod: CaptureMethod.Manual }, confirmationTokenConfirmHandler } })`, then `presentPaymentSheet()`. The handler POSTs to `/api/checkout` with the token id and calls `intentCreationCallback({ clientSecret })`, or `({ error: { code: "Failed", message, localizedMessage } })` with guest copy for 409/402. Check the exact handler signature in the installed `@stripe/stripe-react-native` types before writing it. Re-init the sheet whenever the quote changes. States: loading availability, quote error (reason shown as guest copy), dates just taken (409: refresh availability, clear range), price changed (409: show new total), declined (the sheet shows Stripe's message; the guest can retry another card), sheet cancelled (nothing was created on the server), confirming (poll `/api/checkout/[id]` every 1.5 s up to 30 s), confirmed (success view, "View trip" → Trips), conflict ("Those dates were just booked. Your card wasn't charged."), timeout ("Payment received, confirming your booking" with retry). Motion per AGENTS (PressableScale, one haptic on confirm). Done when every state is reachable with Stripe test cards (`4242…` success, `4000 0000 0000 9995` declined, `4000 0025 0000 3155` 3-D Secure).

### 7. Trips tab
Replace the empty Trips screen with upcoming and past bookings from `/api/bookings` through `useCachedQuery` (cover from Sanity by slug, title, dates, guests, total, status). Loading, error with retry, and the current empty state when there are none. Refetch after a confirmed booking. Done when a booking made in step 6 appears without restarting the app.

### 8. Analytics
PostHog events: `checkout_started` (`stay_id`, `nights`, `guests`), `booking_confirmed` (`stay_id`, `nights`), `checkout_failed` (`reason`: `declined` | `conflict` | `cancelled` | `timeout` | `error`). No amounts tied to people, no card or personal data. Done when the events show in PostHog from a test run.

### 9. Addendum: lost checkout responses (approved after phone testing)
Phone test: Pay showed "You're offline" although the server had booked and charged; a second Pay then hit the guest's own booking. Cause: checkout took 9–38 s (about 15 sequential round trips to Neon/Stripe, fulfillment inline) and the app gave up at 15 s, labelling any timeout "offline".
- **Attempt id:** the confirm handler sends a fresh `attemptId` (UUID) per Pay. Migration `0002_checkout_attempts.sql` adds `checkouts.attempt_id` with a unique index on `(user_id, attempt_id)`. A repeated `POST /api/checkout` with the same attempt returns the same checkout and client secret (or `409 in_progress` while the first request is still running, or the original decline/conflict) without re-pricing or a new hold.
- **Recovery:** on a timeout or network error, the handler re-sends the same body and attempt every 2 s for up to 30 s, then hands the sheet the client secret. An unknown result is never shown as a failure; if it stays unknown, the screen says the result is being checked and points to Trips.
- **Answer sooner:** `/api/checkout` returns once Stripe authorizes; `fulfillPayment` runs after the response via `expo-server` `deferTask` (falls back to a detached promise), with the webhook and the status poll as backstops. Conflicts now surface through the poll (`conflict` state).
- **Timeout:** `/api/checkout` gets 45 s; other routes keep 15 s. A timeout is reported as "taking longer", not "offline".
- **Own booking:** quote and checkout return `409 already_booked` when the overlap is the guest's own live booking; the app says "You already booked these dates" with a link to Trips.
- New direct dependency: `expo-server` (already a transitive dependency of expo-router; same single copy).

### 10. Addendum: booking analytics (PostHog)
The app sends `checkout_started`, `checkout_failed`, and `booking_confirmed` (all arriving in PostHog). Missing: the top of the funnel, the server's real outcomes (a closed app, a lost race, or a failed capture is never recorded), recovery of lost responses, and exceptions. Decisions: server events through `posthog-node` (new dependency, `npx expo install posthog-node`); booking events carry `total_cents` and `currency` (replaces step 8's "no amounts"). Still never card data, tokens, client secrets, or anything the guest types.
- **Server client** `src/server/analytics.ts`: `captureServer(userId, event, properties)` and `captureServerException(error, userId, properties)`. A client per call (`flushAt: 1`, `flushInterval: 0`), `captureImmediate`, then `shutdown`, bounded to 3 s and never throwing, so analytics can't stall or fail a payment. Reads `POSTHOG_PROJECT_TOKEN`/`POSTHOG_HOST` (already in `.env.local`); if missing it warns outside production and no-ops. `distinctId` is the Clerk user id (the app identifies with the same id), taken from the session or the PaymentIntent's `metadata.userId`; system events with no user are skipped, never sent under a shared id. Every server event carries `source: "server"`.
- **Server events:**
  - `checkout_hold_placed` (`/api/checkout`, after the PaymentIntent): `stay_id`, `nights`, `guests`, `total_cents`, `currency`, `payment_status` (`requires_capture` or `requires_action`).
  - `checkout_declined`: `stay_id`, `decline_code` (Stripe's code).
  - `checkout_replayed` (same attempt sent again): `outcome` (`returned`, `in_progress`, `declined`, `conflict`).
  - `booking_completed` (`fulfillPayment`, after capture; the revenue event): `stay_id`, `nights`, `guests`, `total_cents`, `currency`, `fulfilled_by` (`checkout`, `webhook`, `status_poll`).
  - `booking_conflict` (race lost, hold cancelled): `stay_id`, `nights`, `fulfilled_by`.
  - `booking_capture_failed`: `stay_id`, `fulfilled_by`.
  - Exceptions: unexpected errors in checkout, fulfilment, and the webhook go to `captureServerException`.
- **App events** (`book.tsx`, existing `posthog` client):
  - `booking_opened` (`stay_id`): once per screen visit, top of the funnel.
  - `booking_quote_shown` (`stay_id`, `nights`, `guests`, `total_cents`, `currency`): once per distinct quote.
  - `booking_quote_failed` (`stay_id`, `reason`).
  - `checkout_recovered` (`stay_id`, `outcome`: `recovered` or `unknown`): a lost Pay response was answered by the retry, or stayed unknown.
  - `checkout_failed` gains `reason` values `price_changed`, `already_booked`, `unknown`; `booking_confirmed` gains `total_cents`, `currency`.
  - Unexpected client errors in the flow (sheet init, status checks) go to `posthog.captureException`.
- Done when tsc, lint, and the bundle pass, a scripted booking produces `checkout_hold_placed` and `booking_completed` for the test user in PostHog (checked with the PostHog MCP), and a phone booking shows the full chain `booking_opened` → `booking_quote_shown` → `checkout_started` → `booking_completed` → `booking_confirmed` for one person.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android`.
- Happy path on the phone (Expo Go) with `4242 4242 4242 4242`: booking `confirmed` in Neon, PaymentIntent `succeeded` in the Stripe dashboard, amount equal to the server quote, trip in Trips.
- Declined card (`4000 0000 0000 9995`): no booking row, checkout `failed`, dates free again, sheet shows the decline and accepts another card.
- Open the sheet and cancel: no checkout row and no PaymentIntent are created.
- 3-D Secure card: the challenge returns to the app and the booking confirms.
- Race: two checkouts for overlapping dates from two accounts; pay both after forcing the first hold to expire. Exactly one booking; the other PaymentIntent is `canceled` and never captured.
- Price drift: change the price in Sanity between quote and Pay. Checkout returns `price_changed`, nothing is charged, and the new total shows. A PaymentIntent whose amount doesn't match its checkout is never fulfilled.
- Webhook: resend the same event (`stripe events resend`) → no duplicate booking. Stop `stripe listen`, pay, then open the status route → reconciliation confirms the booking.
- Bad signature to `/api/stripe/webhook` → 400. Any other route without a token → 401.
- `npx expo export --platform android` bundle contains no `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or `DATABASE_URL` values (grep `dist/`).

## AGENTS.md updates
- **Commands:** `stripe listen --forward-to http://localhost:8081/api/stripe/webhook` (dev webhooks; prints the `whsec_` secret).
- **Who owns what:** new **Bookings** bullet (Neon owns bookings/checkouts/events; exclusion constraint is the double-booking guarantee; migrations in `db/migrations/`, applied with the Neon MCP) and **Payments** bullet (PaymentSheet with deferred intent + ConfirmationToken, server creates and confirms the manual-capture PaymentIntent in `/api/checkout`, booking written only by `fulfillPayment` after authorization, server-computed cents price from Sanity's live API, webhook + status-route reconciliation; use the Stripe MCP for current docs and test-mode inspection).
- **User data:** replace "until a database exists" with: bookings live in Neon; `homeCity`/`savedStays` stay in Clerk until moved by a plan.
- **Rules:** add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `DATABASE_URL` to the secret list. Amend "API routes call `requireSession`": the Stripe webhook is the one exception and verifies Stripe's signature instead. Prices charged are computed only on the server.
- **Design system:** Trips is built (bookings list); booking screen at `stay/[id]/book`.

## Result
Built as planned plus step 9. Guests pick dates and guests on `stay/[id]/book`, see the server's quote, and pay in PaymentSheet (deferred intent + ConfirmationToken, manual capture). `/api/checkout` holds the nights and confirms the PaymentIntent; `fulfillPayment` writes the booking (exclusion constraint) and captures after the response, with the webhook and the status poll as idempotent backstops. Trips and the profile's Trips stat read `/api/bookings`. Success state animates once (`BookedBadge`, success haptic, reduced-motion safe).
Verified: tsc, lint, Android bundle, no secrets in the bundle; scripted API runs (rules, price drift, 4242 confirmed and captured for the quoted amount, overlap 409, back-to-back OK, decline 402, bad webhook signature 400, duplicate webhook ignored, attempt replay returns the same checkout, own dates `already_booked`); on-device booking confirmed by the user.
Notes: dev-only (no deployed server, Stripe test mode). The Expo dev server adds ~1.5 s per API request and recompiles changed routes on first use, so Pay can take 10-40 s in development; the 45 s timeout and attempt recovery cover it. Not done: two-account race and missed-webhook recovery on device; deploying (EAS Hosting, `origin`, live webhook).
Step 10 (analytics): server events through `posthog-node` in `src/server/analytics.ts` (`checkout_hold_placed`, `checkout_declined`, `checkout_replayed`, `booking_completed`, `booking_conflict`, `booking_capture_failed`, plus exceptions), and app events `booking_opened`, `booking_quote_shown`, `booking_quote_failed`, `checkout_recovered`, with amounts on `booking_confirmed`. Verified in PostHog: a scripted booking produced `checkout_hold_placed`, `checkout_replayed` (`returned`), and `booking_completed` (`fulfilled_by: checkout`, `total_cents` 61364) with `source: server`, on the same person as that user's app events; `posthog-node` is not in the app bundle.
