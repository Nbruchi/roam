// Server only (reads SANITY_ORGANIZATION_TOKEN through context-rpc). Import only from `+api` files.
// Roam's policy sentences for /api/ask, from the `roam-policies` Knowledge Base endpoint.
//
// The entries' bullets are rewritten summaries, so they're never shown. Each entry ends with
// footnotes that quote one sentence of a `policy` document word for word:
//   [^5w5x3pjnqv]: "If a host cancels your booking, you receive a full refund, including all fees" (Cancellations, line 11)
// A quote is kept only if it appears in that policy's body (public CDN read), and the whole sentence
// from the body is used, so a KB rebuild that paraphrases never reaches a guest. Guest text never
// reaches Context: the same fixed paths are read for every question.

import type { PolicySentence } from "@/lib/ask-read";
import { sanityQuery } from "@/lib/sanity/fetch";
import { POLICY_TEXT_QUERY } from "@/lib/sanity/queries";
import { callContextTool, ContextError } from "@/server/context-rpc";

/** Both entries in the "Roam guest policies" KB (outline checked 2026-11-29). */
export const KB_PATHS = ["booking_money_policies", "guest_stay_policies"];
const CACHE_TTL_MS = 5 * 60_000;

export type Footnote = { id: string; quote: string; policy: string };
type PolicyText = { title: string; body?: string };

const FOOTNOTE = /^\[\^([A-Za-z0-9]+)\]:\s*"(.+)"\s*\((.+?),\s*line\s+\d+\)\s*$/gm;

/** Every footnote quote in the entries' text. */
export function parseFootnotes(text: string): Footnote[] {
  return [...text.matchAll(FOOTNOTE)].map((m) => ({ id: m[1], quote: m[2], policy: m[3] }));
}

const SENTENCE_END = /[.!?]/;

/** The sentence of `body` around `body[at, at + length)`, from its start to its closing mark. */
function sentenceAround(body: string, at: number, length: number): { text: string; start: number } {
  let start = at;
  while (start > 0 && !(SENTENCE_END.test(body[start - 1]) || body[start - 1] === "\n")) start--;
  let end = at + length;
  while (end < body.length && !SENTENCE_END.test(body[end]) && body[end] !== "\n") end++;
  if (end < body.length && SENTENCE_END.test(body[end])) end++;
  return { text: body.slice(start, end).trim(), start };
}

/**
 * The footnotes whose quote appears word for word in the body of the policy they name, as whole
 * sentences, one per sentence. `dropped` lists the rest, for logs.
 */
export function verifyFootnotes(
  notes: Footnote[],
  policies: PolicyText[],
): { sentences: PolicySentence[]; dropped: Footnote[] } {
  const sentences: PolicySentence[] = [];
  const dropped: Footnote[] = [];
  const seen = new Set<string>();
  for (const note of notes) {
    const body = policies.find((p) => p.title === note.policy)?.body ?? "";
    const at = note.quote ? body.indexOf(note.quote) : -1;
    if (at < 0) {
      dropped.push(note);
      continue;
    }
    const { text, start } = sentenceAround(body, at, note.quote.length);
    const key = `${note.policy}\u0000${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sentences.push({ id: note.id, policy: note.policy, text, at: start });
  }
  return { sentences, dropped };
}

async function readSentences(): Promise<PolicySentence[]> {
  const [entries, policies] = await Promise.all([
    callContextTool(process.env.SANITY_CONTEXT_MCP_KB_URL, "SANITY_CONTEXT_MCP_KB_URL", "knowledge_base_read", {
      paths: KB_PATHS,
    }),
    sanityQuery<PolicyText[]>(POLICY_TEXT_QUERY),
  ]);
  const notes = parseFootnotes(entries);
  const { sentences, dropped } = verifyFootnotes(notes, policies);
  for (const d of dropped) {
    // Cause: KB data. The quote isn't in its policy's body (KB out of date, or paraphrased).
    console.warn(`[ask] dropped KB quote ${d.id} (${d.policy}): not word for word in the policy`);
  }
  if (!sentences.length) {
    throw new ContextError(`No verified policy sentences (${notes.length} footnotes, ${policies.length} policies)`);
  }
  return sentences;
}

let cache: { sentences: PolicySentence[]; at: number } | undefined;

/** Verified policy sentences, cached for five minutes. A failed refresh serves the stale copy. */
export async function policySentences(): Promise<PolicySentence[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.sentences;
  try {
    const sentences = await readSentences();
    cache = { sentences, at: Date.now() };
    return sentences;
  } catch (error) {
    if (!cache) throw error;
    console.warn("[ask] KB refresh failed; using the cached sentences", (error as Error).message);
    return cache.sentences;
  }
}
