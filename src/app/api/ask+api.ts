// POST /api/ask. Checks the Clerk session, loads Roam's verified policy sentences (roam-policies
// Knowledge Base, cached), and asks Jev which stay topics and which sentences answer the guest's
// question. Body: `{ question }`. Response: `AskResponse` (`{ topics, policies, source: "jev" }`).
// Stay cards are built in the app from the loaded stay; policy cards show the sentences as stored.

import { MAX_QUESTION, pickAnswers, type AskResponse } from "@/lib/ask-read";
import { requireSession } from "@/server/auth";
import { policySentences } from "@/server/ask/kb";
import { readQuestion } from "@/server/ask/jev";

export async function POST(request: Request) {
  await requireSession(request);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>).question : undefined;
  const question = typeof value === "string" ? value.trim() : "";
  if (!question) return Response.json({ error: "Send a question" }, { status: 400 });
  if (question.length > MAX_QUESTION) return Response.json({ error: `Question over ${MAX_QUESTION} characters` }, { status: 400 });

  let sentences;
  try {
    sentences = await policySentences();
  } catch (error) {
    // Cause: the KB endpoint (URL, token, timeout), the policy read, or no quote passed verification.
    console.error("[ask] policies unavailable", (error as Error).message);
    return Response.json({ error: "Answers are unavailable" }, { status: 502 });
  }

  try {
    const answers = await readQuestion(question, sentences);
    const body: AskResponse = { ...pickAnswers(answers, sentences), source: "jev" };
    return Response.json(body);
  } catch (error) {
    // Cause: Jev (network, key, timeout). The app falls back to keyword stay cards.
    console.error("[ask] Jev failed", (error as Error).message);
    return Response.json({ error: "Answers are unavailable" }, { status: 502 });
  }
}
