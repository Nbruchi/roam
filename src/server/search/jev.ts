// Server only (reads TYPESAFE_AI_API_KEY through the provider). Import only from `+api` files.
// One batched Jev call per sentence: a wanted/avoided/not_mentioned choice for every code-owned
// option, and a meaning choice for every number code found. Jev never produces a value.

import { typeSafeAi } from "@ai-sdk/typesafe-ai";
import { experimental_decide } from "ai";

import type { NumberMention } from "@/lib/search/numbers";
import {
  AMENITY_KEYS,
  AMENITY_OPTIONS,
  NUMBER_MEANINGS,
  PETS_OPTION,
  PROPERTY_TYPES,
  STANCE_CRITERIA,
  TYPE_OPTIONS,
  VIBES,
} from "@/lib/search/options";
import { questionId, type Answers } from "@/lib/search/read";

export const JEV_TIMEOUT_MS = 5_000;

type ChoiceQuestion = { type: "choice"; instructions: string; criteria: Record<string, string> };

const stance = (what: string): ChoiceQuestion => ({
  type: "choice",
  instructions: `Does the sentence want, avoid, or not mention ${what}?`,
  criteria: { ...STANCE_CRITERIA },
});

/** The questions for one sentence. Exported so checks can see exactly what Jev was asked. */
export function buildQuestions(numbers: NumberMention[]): Record<string, ChoiceQuestion> {
  const q: Record<string, ChoiceQuestion> = {};
  for (const t of PROPERTY_TYPES) q[questionId.type(t)] = stance(TYPE_OPTIONS[t]);
  for (const a of AMENITY_KEYS) q[questionId.amenity(a)] = stance(AMENITY_OPTIONS[a]);
  q[questionId.pets] = stance(PETS_OPTION);
  for (const v of VIBES) q[questionId.vibe(v)] = stance(`a ${v} vibe`);
  for (const n of numbers) {
    q[n.id] = {
      type: "choice",
      instructions: `What does "${n.raw}" mean in "${n.mention}"?`,
      criteria: { ...NUMBER_MEANINGS },
    };
  }
  return q;
}

/** Throws on failure or after JEV_TIMEOUT_MS; the route then falls back to the code parser. */
export async function readSentence(sentence: string, numbers: NumberMention[]): Promise<Answers> {
  const result = await experimental_decide({
    model: typeSafeAi.decisionModel("jev-latest"),
    state: { sentence },
    questions: buildQuestions(numbers),
    abortSignal: AbortSignal.timeout(JEV_TIMEOUT_MS),
    maxRetries: 0,
  });
  return result.answers as Answers;
}
