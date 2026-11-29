// POST /api/ask from the app. Plain TS: the caller passes Clerk's getToken. Throws on any failure,
// including the timeout, so the chat can fall back to keyword stay cards.

import { TOPICS, type TopicKey } from "@/lib/ask";
import type { AskResponse, PolicyAnswer } from "@/lib/ask-read";

/** Jev plus a cold Knowledge Base read is about 2.5 s; past this the chat falls back. */
export const ASK_TIMEOUT_MS = 8_000;

const TOPIC_KEYS = new Set<string>(TOPICS.map((t) => t.key));

/** Keeps only known topics and well-formed policies from the response. */
function readResponse(raw: unknown): AskResponse {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(r.topics) || !Array.isArray(r.policies)) throw new Error("Ask route returned an unexpected body");
  const topics = r.topics.filter((t): t is TopicKey => typeof t === "string" && TOPIC_KEYS.has(t));
  const policies = r.policies.filter(
    (p): p is PolicyAnswer =>
      !!p &&
      typeof p.title === "string" &&
      Array.isArray(p.sentences) &&
      p.sentences.length > 0 &&
      p.sentences.every((s: unknown) => typeof s === "string"),
  );
  return { topics, policies, source: "jev" };
}

export async function askRoute(question: string, getToken: () => Promise<string | null>): Promise<AskResponse> {
  const token = await getToken();
  if (!token) throw new Error("No session token");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  try {
    // Relative: resolves to the dev server in development (production needs an `origin`).
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ question }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Ask route failed (${res.status})`);
    return readResponse(await res.json());
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Ask route timed out");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
