// Server only (reads TYPESAFE_AI_API_KEY through the provider). Import only from `+api` files.
// One batched Jev call per guest question: does it ask about each stay topic, and does each verified
// Roam policy sentence help answer it? Jev never writes text; the chat shows only stored words.

import { typeSafeAi } from "@ai-sdk/typesafe-ai";
import { experimental_decide } from "ai";

import type { TopicKey } from "@/lib/ask";
import { askQuestionId, SENTENCE_CHOICES, TOPIC_CHOICES, type PolicySentence } from "@/lib/ask-read";
import type { Answers } from "@/lib/search/read";

export const JEV_TIMEOUT_MS = 5_000;

/** What each stay topic covers, in the question Jev is asked. */
const TOPIC_SUBJECTS: Record<TopicKey, string> = {
  checkIn: "check-in or checkout times",
  cancellation: "this stay's cancellation policy or refunds",
  pets: "bringing pets",
  houseRules: "this stay's house rules (smoking, parties, quiet hours)",
  guests: "how many guests can stay",
  amenities: "this stay's amenities",
  price: "this stay's price or fees",
};

type ChoiceQuestion = { type: "choice"; instructions: string; criteria: Record<string, string> };

/** The questions for one guest question. Exported so checks can see exactly what Jev was asked. */
export function buildAskQuestions(sentences: PolicySentence[]): Record<string, ChoiceQuestion> {
  const q: Record<string, ChoiceQuestion> = {};
  for (const [key, subject] of Object.entries(TOPIC_SUBJECTS) as [TopicKey, string][]) {
    q[askQuestionId.topic(key)] = {
      type: "choice",
      instructions: `Does the guest's question ask about ${subject}?`,
      criteria: {
        [TOPIC_CHOICES.yes]: "The question asks about this, by name or a direct synonym.",
        [TOPIC_CHOICES.no]: "The question does not ask about this.",
      },
    };
  }
  // Wording from plan 11, step 1: a stricter "directly states" criterion missed real answers.
  for (const s of sentences) {
    q[askQuestionId.sentence(s.id)] = {
      type: "choice",
      instructions: `Roam policy (${s.policy}): "${s.text}" Does this sentence help answer the guest's question?`,
      criteria: {
        [SENTENCE_CHOICES.yes]:
          "A guest who asked this question would want to read this sentence: it fully or partly answers it, or states the rule that applies.",
        [SENTENCE_CHOICES.no]: "The sentence is about a different subject than the question.",
      },
    };
  }
  return q;
}

/** Throws on failure or after JEV_TIMEOUT_MS. */
export async function readQuestion(question: string, sentences: PolicySentence[]): Promise<Answers> {
  const result = await experimental_decide({
    model: typeSafeAi.decisionModel("jev-latest"),
    state: { question },
    questions: buildAskQuestions(sentences),
    abortSignal: AbortSignal.timeout(JEV_TIMEOUT_MS),
    maxRetries: 0,
  });
  return result.answers as Answers;
}
