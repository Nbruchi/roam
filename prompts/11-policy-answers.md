# 11 · Policy answers: Jev picks, the Knowledge Base supplies the words

Status: done

## Goal
In "Ask about this stay", a typed question goes to `POST /api/ask`. Jev decides which of the stay's topics and which of Roam's policy sentences answer it. The chat shows the stay's own fields (today's card builders) plus one card per Roam policy, holding that policy's chosen sentences word for word with a source tag. Nothing is generated.

## Decisions
- **Where the policy words come from (checked 2026-11-29).** The `roam-policies` endpoint (`SANITY_CONTEXT_MCP_KB_URL`, Knowledge Base mode, KB `kbvfULDKThCb` "Roam guest policies") has 2 entries: `booking_money_policies` and `guest_stay_policies`.
  - Each entry's bullets are rewritten summaries, so they can't be shown as answers.
  - Each entry ends with footnotes such as `[^5w5x3pjnqv]: "If a host cancels your booking, you receive a full refund, including all fees" (Cancellations, line 11)`. Each footnote quotes one sentence word for word and names its source `policy` document. There are 27 footnotes across 6 policies: Booking and check-in, Payments and fees, Cancellations, Pets, Safety, Contacting support.
  - **The answer units are these 27 footnote quotes.** Code parses them out of the entries. Jev only chooses among them.
- **Text is checked against the source before it's shown.** The route also reads the 6 `policy` documents from the public CDN (`title`, `body`). It keeps a quote only if it appears in the body of the policy its footnote names. It then shows the whole sentence from the body, including the final period the quote leaves out. Quotes that don't match are dropped and logged, so a KB rebuild that paraphrases can never reach a guest.
- **Reading the KB.** One stateless JSON-RPC `tools/call knowledge_base_read { paths: [both entries] }`, with the same transport as `runGroq` (about 2 s). The parsed sentence list and the policy bodies are cached in the route for 5 minutes, like `knownCities`. Paths come from code (`KB_PATHS`), not from the outline. **Guest text never reaches Context:** `knowledge_base_search` isn't used, so Context is read the same way for every question.
- **One Jev call per question** (`experimental_decide`, `jev-latest`, 5 s abort, `maxRetries: 0`), with state `{ question }`:
  - **Stay topics:** a `choice` per `TopicKey` (7), with `asks` / `not_asked`. This replaces keyword matching for typed questions. Chips still send their topic directly (no route call).
  - **Policy sentences:** a `choice` per sentence (27), with `answers` / `not_answer` (wording in the step 1 findings). The sentence is in the question's instructions.
  - Named amenities (the yes/no rows) stay with `namedAmenities` in code.
  - A topic counts at `TOPIC_MIN_PROBABILITY` 0.85 and a sentence at `POLICY_MIN_PROBABILITY` 0.75 (step 1 findings).
- **Step 1 findings (2026-11-29).**
  - All 27 footnote quotes appear word for word in their policy's `body`. Each quote leaves off the sentence's final period.
  - Jev took 380–1,090 ms for 34 questions. With the strict sentence criterion ("directly states something the guest asked about"), real answers came back at 0.52–0.72 (fire extinguisher, under 18, Pet Friendly) and "You pay the full amount when you book" wasn't chosen at all.
  - The working wording:
    - Instruction: `Roam policy (<title>): "<sentence>" Does this sentence help answer the guest's question?`
    - `answers`: "A guest who asked this question would want to read this sentence: it fully or partly answers it, or states the rule that applies."
    - `not_answer`: "The sentence is about a different subject than the question."
  - With that wording, the expected sentences scored 0.76–1.00 over two runs. The closest one is under 18, at 0.76 and 0.78, hence 0.75.
  - Off-target sentences stayed at or below 0.71, except "For questions about a specific stay, message the host first" (0.89 on "when do I get the door code", which is acceptable). "Is there a gym nearby" got nothing over 0.48, so it shows `NO_ANSWER`.
  - Topics landed at 0.99–1.00 when named, so 0.85 stays. "What if the host cancels" gave the cancellation topic 0.79–0.83, so no stay card, and the Cancellations policy card answers it.
- **Cards (user's answer: one per policy).** Stay cards come first, in `TOPICS` order, built in the app from the loaded stay as today. Policy cards follow, ranked by their best sentence's probability. Each one:
  - Title: the policy title (e.g. "Cancellations").
  - Paragraphs: the chosen sentences in document order.
  - Source: `Roam policy · <title>`.
  - Icon: `ShieldCheck`. `AnswerCard` gains `kind?: "policy"` to pick it.
  - At most 3 policy cards, ranked by their best sentence's probability.
  - No stay topic and no policy sentence → `NO_ANSWER` as today. A stay topic with no data still adds `NO_ANSWER` only when there are no policy cards either.
- **Route contract.** `POST /api/ask` with body `{ question }` (trimmed, 1–300 characters). The stay id isn't needed, because stay cards are built in the app. Response `{ topics: TopicKey[], policies: { title, sentences: string[] }[], source: "jev" }`. `requireSession` runs first. Errors:
  - 400 for a bad body.
  - 502 `{ error }` when Jev fails, or when the KB can't be read and nothing is cached. The stale cache is used when it exists.
- **Fallback (user's answer: keyword stay cards only).** If the route fails or takes over 8 s, the app runs `matchTopics` (today's code), shows no policy cards, and shows a muted line under that reply: "Quick answer: Roam's policies weren't checked." It never guesses policies.
- **Loading.** The guest's bubble appears at once. Below it a muted "Checking this stay and Roam's policies…" row shows until the cards replace it (same `FadeInDown` entrance). Send is disabled while a question is in flight. Haptic stays once per send.
- **Analytics.** `stay_ask_sent` gains `source` (`chip` | `jev` | `local`) and `policy_count`, and keeps `topics` and `answered`. It's captured when the reply arrives. Never the question text or policy text.
- **Code layout.**
  - `src/server/context-rpc.ts`: `callContextTool(url, name, args)` (fetch + `readReply` moved out of `search/context.ts`, which then calls it). Search behavior doesn't change.
  - `src/server/ask/kb.ts`: reads the entries, `parseFootnotes`, verifies against the policies, and caches.
  - `src/server/ask/jev.ts`: `buildAskQuestions`, `readQuestion`.
  - `src/lib/ask-read.ts` (plain TS, pure): `pickAnswers(answers, sentences)` → `{ topics, policies }`. It applies the threshold, grouping, and the cap.
  - `src/app/api/ask+api.ts`.
  - App: `askRoute(question, getToken)` in `src/lib/ask-route.ts` (POST with an 8 s timeout, throws on failure), and `policyCards(policies)` in `src/lib/ask.ts`.
- **No new dependency, service, env var, or schema change.** `SANITY_CONTEXT_MCP_KB_URL` and the organization token are already in `.env.local`.
- **Defaults I picked:** a 5-minute KB cache, a 3-card policy cap, the loading copy above, and the source label format `Roam policy · <title>`.

## Out of scope
- Chips calling the route. They keep answering instantly from the stay.
- Persisting chats.
- Stay-specific KB content (the KB deliberately leaves stays out).
- Production hosting of the route.
- Editing the KB or the endpoint's Instructions.
- `knowledge_base_search`.

## Steps
### 1. Spike (scratchpad, no app code)
1. Parse the footnotes from a live `knowledge_base_read` and confirm that all 27 match a policy body.
2. One `experimental_decide` call with the 34 questions for these questions, recording probabilities and latency:
   - "can I bring my dog?"
   - "what if the host cancels?"
   - "when do I get the door code"
   - "is there a fire extinguisher"
   - "how much is the cleaning fee and when am I charged"
   - "can my 16 year old stay alone"
   - "is there a gym nearby"
3. Set `ASK_MIN_PROBABILITY` from the results and write the findings under Decisions.

### 2. Shared transport
Extract `callContextTool` into `src/server/context-rpc.ts` and switch `runGroq` to it. Done when tsc and lint pass and one `/api/search` curl with a test session returns the same results as before.

### 3. Server modules and pure logic
`src/server/ask/kb.ts`, `src/server/ask/jev.ts`, `src/lib/ask-read.ts`. Done when a scratch script runs `parseFootnotes` on the saved entry text (27 sentences, 6 policies) and `pickAnswers` on hand-written answers (threshold, grouping, cap, document order).

### 4. Route `src/app/api/ask+api.ts`
`requireSession` → validate → KB sentences (cached) → `readQuestion` (it needs the sentences) → `pickAnswers` → respond. Every failure is logged with its cause (KB read, verification, Jev, or code). Check with curl: 401 with no token or a junk token, 400 for an empty or 301-character question, and 200 with a Clerk test session.

### 5. App
- `ask-route.ts`.
- `policyCards` plus `kind: "policy"` in `ask.ts`.
- `AnswerCard` gets the `ShieldCheck` icon.
- `ask.tsx`: async typed questions with a pending row, the fallback line, disabled send while pending, and the analytics changes. Chips are unchanged.
- Each exchange holds `{ question, status: "pending" | "done", cards, source }`.

### 6. Close out
Verification, `## Result`, the AGENTS.md updates, and the report.

## Verification
- `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform android`. Grep the bundle for `SANITY_ORGANIZATION_TOKEN`, `TYPESAFE`, `knowledge_base_read`, `src/server`, and `@ai-sdk`: none should appear.
- The route on the 7 spike questions, recording topics, policy cards, probabilities, and latency, and explaining any miss by cause (KB data, Jev's decision, or code). Expected:
  1. dog → pets topic + Pets.
  2. host cancels → Cancellations ("If a host cancels…").
  3. door code → Booking and check-in (48 hours).
  4. extinguisher → Safety.
  5. cleaning fee → price topic + Payments and fees.
  6. 16-year-old → Booking and check-in (under 18).
  7. gym → `NO_ANSWER`.
- Tamper check: feed `kb.ts` an entry with a changed quote and confirm the quote is dropped and logged.
- Fallbacks: a bad `TYPESAFE_AI_API_KEY` gives 502, and the app shows keyword stay cards with the quick-answer line. A bad KB URL with an empty cache gives 502. With a warm cache, answers still come back.
- On the phone (you): open a stay → Ask about policies → type questions 1, 2 and 7. Then tap a chip (instant, no pending row).

## AGENTS.md updates
- **Policy knowledge:** replace the paragraph with the following. `roam-policies` (Knowledge Base mode, `SANITY_CONTEXT_MCP_KB_URL`) is read in `src/server/ask/kb.ts` with one `knowledge_base_read` of both entries (code-owned paths, 5-minute cache, guest text never sent). Answers are the entries' footnote quotes, never the bullets. Each quote is verified against its `policy` document body (CDN), and the full sentence is shown.
- **Typed decisions:** add Ask: one call per typed question, with a `choice` per `TopicKey` and per verified policy sentence, `ASK_MIN_PROBABILITY`. Chips skip the route.
- **Rules / Design system:** replace "'Ask about policies' opens `stay/[id]/ask`: static, no backend…" with the route flow, card order (stay cards, then up to 3 policy cards), the `Roam policy · <title>` source label, and the keyword fallback with its quick-answer line.

## Result
Built as planned. Checked on a dev server; not yet tried on a phone.
- **Changes from the plan:**
  - The KB has 27 footnote quotes, not 19.
  - There are two thresholds: topics at 0.85 and sentences at 0.75, with looser sentence criteria (step 1 findings).
  - The KB read and Jev run in sequence, because Jev's questions include the sentences.
  - When policies were checked and nothing answered, the no-answer card reads "No answer in this stay's details or Roam's policies". The old card stays for chips and the fallback.
  - `callContextTool` now joins every text item in a reply.
- **Route readings (2026-11-29, 1.8–2.6 s each):** all 7 questions matched the expected cards.
  - Dog → pets topic + Pets (4 sentences).
  - Host cancels → Cancellations.
  - Door code → Booking and check-in (2 sentences) + Contacting support ("message the host first").
  - Extinguisher → Safety.
  - Cleaning fee → price topic + Payments and fees (2 sentences).
  - 16-year-old → Booking and check-in (under 18).
  - Gym → nothing.
- **Checks:**
  - 401 with no token or a junk token. 400 for an empty or 301-character question and for a body that isn't JSON.
  - A bad TypeSafe key gives 502, with `authentication_error` logged.
  - A missing KB URL gives 502. This happened on a dev server started before `SANITY_CONTEXT_MCP_KB_URL` was added: env vars load only at start.
  - The tampered quote was dropped.
  - The Android bundle has no secret names or values, no `src/server`, and no `knowledge_base_read`.
- **Not done:**
  - The on-phone steps.
  - The app-side fallback has only been checked through the card builder, not on a device.
  - Latency stays about 2 s even with a warm cache. That's Jev plus the dev server, and it should be re-measured on a deployed host.
