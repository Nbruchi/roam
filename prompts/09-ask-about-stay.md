# 09 · Ask about this stay

Status: done

Design: none. Built from Roam's design system (`prompts/assets/design.png`: chips, input fields, policy card, tags). Reference for structure: plan 10 of the sibling `airbnb-clone` project.

## Goal
On a stay's details screen, "Ask about policies" opens a full-screen chat, "Ask about this stay". Guests type a question or tap a topic chip, and each reply is one answer card per topic showing this stay's own data word for word, with a source label. No backend: topics are matched by keywords in code, and answers come from the stay `useStay` already loaded.

## Decisions
- **Design (user's answer):** no mockup. Composed only from existing tokens and components. Every layout value below is my choice, not measured from an image.
- **Answer data (user's answer):** cards come from the loaded `StayDetail` (`houseRules`, `cancellation`, `petsAllowed`, `maxGuests`, `amenities`, `pricePerNight`, `cleaningFee`). No new query, fetch, API route, dependency or schema change. Keyword matching is a stand-in for Jev, replaced when policy Q&A is built.
- **Route:** `src/app/(app)/stay/[id]/ask.tsx` → `/stay/<slug>/ask`, pushed full screen. `stay/[id].tsx` moves to `stay/[id]/index.tsx` (same URL, no code change). Layout registers `stay/[id]/index` and `stay/[id]/ask`.
- **Entry:** the "Ask about policies" `PolicyCard` pushes the chat. It no longer opens the House rules sheet; `HouseRulesSheet` is deleted, since the "House rules" topic card shows the same rows. Cancellation and host sheets are unchanged.
- **Topics, chips and cards** (chip order = card order when one question hits several topics). Each chip sends its question as the guest's message:
  | Chip | Question sent | Card content (word for word) | Source label |
  | --- | --- | --- | --- |
  | Check-in | When are check-in and checkout? | Check-in / Check-out rows (`formatTime`) | House rules |
  | Cancellation | What's the cancellation policy? | `headline`, `summary`, "Full refund up to N days before check-in.", `terms` | Cancellation policy |
  | Pets | Can I bring my pet? | Pets: Allowed / Not allowed | Stay details |
  | House rules | What are the house rules? | quiet hours, smoking, parties, pets rows, then `additionalRules` | House rules |
  | Guests | How many guests can stay? | Up to N guests | Stay details |
  | Amenities | What amenities are there? | the stay's amenity labels as `Tag`s | Stay details |
  | Price | How much does it cost? | $price / night, cleaning fee $X | Stay details |
- **Keyword match** (case-insensitive, start of word, curly apostrophes normalized), pure functions in `src/lib/ask.ts`:
  - checkIn: `check in`, `check-in`, `checkin`, `checkout`, `check out`, `arriv`, `leave`, `late`, `early`, `key`
  - cancellation: `cancel`, `refund`
  - pets: `pet`, `dog`, `cat`, `animal`
  - houseRules: `rule`, `smok`, `part`, `quiet`, `noise`, `event`, `loud`
  - guests: `guest`, `people`, `person`, `sleep`, `how many`
  - amenities: `amenit`, `have`, plus every amenity label/key word (`wifi`, `wi-fi`, `pool`, `hot tub`, `parking`, `kitchen`, ...). A question that names a specific amenity gets a yes/no row for it ("Parking: Yes" / "Parking: Not listed") instead of the full list.
  - price: `price`, `cost`, `fee`, `cheap`, `night`, `pay`, `clean`
- **No match, or a matched topic with no data** (e.g. `houseRules` null): that card reads "No answer in this stay's details" with "This stay's details don't cover this. Contact Roam support." and no source label. Follows the "say so and point to support" rule. Roam-wide `policy` documents aren't loaded, so questions only they answer get this card.
- **Layout (top to bottom):**
  - Header row with safe-area top: back `IconButton` (`outline`, `nav`), then "Ask about this stay" (`title`) over the stay title (`caption`, 1 line). Hairline `border-line` below.
  - Messages (`ScrollView`, scrolls to end on each send, `keyboardShouldPersistTaps="handled"`):
    - Opening Roam message (left, `bg-surface-alt`, `rounded-xl`, `body`): "Ask about check-in, pets, cancellation and more. Answers come word for word from this stay's details."
    - Guest message: right-aligned, `bg-lavender`, `rounded-xl`, `label`, max ~80% width.
    - Reply: a column of answer cards, left-aligned, full width. Card = `bg-lavender-soft` `rounded-xl` `p-4` (PolicyCard look, not pressable): icon tile (`size-10 rounded-lg bg-lavender/40`, topic icon) + title (`label`), then content rows (label left / value right, `border-line` hairlines, same as the old house-rules rows) or verbatim paragraphs, then the source label: `Tag variant="info"` with a `FileText` icon, e.g. "Source: House rules".
  - Topic chips: horizontal `ScrollView` of `Chip variant="filter"` above the input, visible the whole time.
  - Input bar (`border-t border-line`, safe-area bottom): `Input` with `icon={MessageCircle}`, placeholder "Ask about this stay", `returnKeyType="send"`, `trailing` = send button (round `bg-primary`, `ArrowUp`, label "Send"). New `IconButton variant="primary"` (`bg-primary`) for it. Disabled at `opacity-40` when the text is blank; the keyboard's Send key does nothing then.
  - `KeyboardAvoidingView` as in `auth-screen.tsx`.
- **Replies arrive instantly** (no fake typing delay). Messages live in component state only and are lost when the screen closes.
- **Motion:** each new message enters once with `FadeInDown` (ease-out bezier, `ReduceMotion.System`); the list uses `LinearTransition`. Haptic: `lightImpact` once per send (chip or button).
- **States:** `useStay(id)` (usually cached from details). Loading: header plus "Loading this stay…". Error: `LoadError` with retry. Not found: "This stay isn't available" + "Go back". The input and chips only show when loaded.
- **PostHog:** `stay_ask_opened { stay_id }` once on load; `stay_ask_sent { stay_id, from: "chip" | "typed", topics: TopicKey[], answered: boolean }`. Never the question text.

## Out of scope
Jev, the Context endpoint, the `/api/ask` route, Clerk token checks, Roam-wide `policy` documents, persisting chats, generated text, a "read full policy" link from cards.

## Steps
### 1. Matching and cards in plain TS
Create `src/lib/ask.ts`: `TopicKey`, `TOPICS` (key, chip, question, icon name-free keywords), `matchTopics(text)`, and `answerCards(stay, topics, text)` returning `AnswerCard[]` (`key`, `topic`, `title`, `rows?: {label, value}[]`, `paragraphs?: string[]`, `tags?: string[]`, `source?: string`) plus `NO_ANSWER`. Uses `formatTime`, `AMENITY_LABELS`. Done: tsc passes.

### 2. Components
`src/components/ask/answer-card.tsx` (maps topic → Lucide icon), `src/components/ask/topic-chips.tsx`, `src/components/ask/message.tsx` (Roam/guest bubbles). Add `variant="primary"` to `IconButton`. Done: tsc + lint pass.

### 3. Route and entry
Move `stay/[id].tsx` → `stay/[id]/index.tsx`; add `stay/[id]/ask.tsx` with header, messages, chips, input, states, analytics, motion, haptics. Update `(app)/_layout.tsx` screens. Point "Ask about policies" at `router.push(\`/stay/${stay.id}/ask\`)`, delete `HouseRulesSheet` and its import. Done: bundle check passes, details screen unchanged except the card.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android`.
- Run `matchTopics` against realistic inputs with a throwaway `npx tsx` script: "what time can we check in?" → checkIn; "can I bring my dog and is there parking?" → pets, amenities (Parking row); "is smoking allowed" → houseRules; "how much is cleaning" → price; "refund if I cancel" → cancellation; "is there a gym nearby" → none; "carpet" → not pets.
- On phone: open a stay → "Ask about policies" → chat opens; tap each chip → its question then cards with source labels; type a multi-topic question → several cards in table order; type nonsense → no-answer card; blank input → send disabled; back returns to the stay.

## AGENTS.md updates
- Design system: replace "'Ask about policies' opens house rules until policy Q&A exists" with: "'Ask about policies' opens `stay/[id]/ask`: keyword topics in `src/lib/ask.ts` map to the loaded stay's fields, one answer card per topic with a source label. Replaced by Jev + the Context endpoint when policy Q&A is built; keep the card builders."
- Rules: the stay screen is `src/app/(app)/stay/[id]/index.tsx`; sheets list drops house rules.

## Result
Built as planned. `src/lib/ask.ts` (topics, keyword match, card builders), `src/components/ask/` (answer card, topic chips, bubble), `src/app/(app)/stay/[id]/ask.tsx`, `IconButton variant="primary"`. The stay screen moved to `stay/[id]/index.tsx`; `HouseRulesSheet` is gone. Keyword lists dropped `car`, `ac`, `spa` and `have`, because they matched unrelated words ("carpet", "access", "space", "I have a dog"). tsc, lint, bundle export and a matcher run over 11 realistic questions pass. Device comparison is still pending.
