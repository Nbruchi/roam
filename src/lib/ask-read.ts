// Plain TS, shared by /api/ask and the app. Turns Jev's answers for one guest question into the stay
// topics and Roam policy sentences that answer it. Jev only chose among options code gave it: the
// stay's topics and the policy sentences verified word for word against Sanity. This file applies
// the thresholds, groups sentences by policy, and caps the cards. Pure, so checks can run it.

import { TOPICS, type TopicKey } from "@/lib/ask";
import type { Answers, ChoiceAnswer } from "@/lib/search/read";

/** Named topics came back at 0.99+ in plan 11's spike; 0.85 keeps near misses out. */
export const TOPIC_MIN_PROBABILITY = 0.85;
/** Real answers scored 0.76–1.00 and off-target sentences 0.71 or less (plan 11, step 1). */
export const POLICY_MIN_PROBABILITY = 0.75;
export const MAX_POLICY_CARDS = 3;
export const MAX_QUESTION = 300;

/** One verified sentence from a Roam policy, exactly as its `body` has it. */
export type PolicySentence = {
  id: string;
  /** The policy document's title, e.g. "Cancellations". */
  policy: string;
  text: string;
  /** Position in the policy's body, for document order inside a card. */
  at: number;
};

export type PolicyAnswer = { title: string; sentences: string[] };

/** What POST /api/ask returns. */
export type AskResponse = { topics: TopicKey[]; policies: PolicyAnswer[]; source: "jev" };

export const askQuestionId = {
  topic: (k: TopicKey) => `topic_${k}`,
  sentence: (id: string) => `policy_${id}`,
};

export const TOPIC_CHOICES = { yes: "asks", no: "not_asked" } as const;
export const SENTENCE_CHOICES = { yes: "answers", no: "not_answer" } as const;

/** The probability that the answer is `yes`, or 0 when Jev chose otherwise. */
function yesProbability(a: ChoiceAnswer | undefined, yes: string): number {
  if (!a || a.choice !== yes) return 0;
  return a.probabilities[yes] ?? 0;
}

/**
 * Topics in TOPICS order, then up to MAX_POLICY_CARDS policies ranked by their best sentence, each
 * holding its chosen sentences in document order.
 */
export function pickAnswers(answers: Answers, sentences: PolicySentence[]): Omit<AskResponse, "source"> {
  const topics = TOPICS.map((t) => t.key).filter(
    (k) => yesProbability(answers[askQuestionId.topic(k)], TOPIC_CHOICES.yes) >= TOPIC_MIN_PROBABILITY,
  );

  const byPolicy = new Map<string, { best: number; picked: PolicySentence[] }>();
  for (const s of sentences) {
    const p = yesProbability(answers[askQuestionId.sentence(s.id)], SENTENCE_CHOICES.yes);
    if (p < POLICY_MIN_PROBABILITY) continue;
    const group = byPolicy.get(s.policy) ?? { best: 0, picked: [] };
    group.best = Math.max(group.best, p);
    group.picked.push(s);
    byPolicy.set(s.policy, group);
  }
  const policies = [...byPolicy.entries()]
    .sort((a, b) => b[1].best - a[1].best)
    .slice(0, MAX_POLICY_CARDS)
    .map(([title, g]) => ({ title, sentences: g.picked.sort((a, b) => a.at - b.at).map((s) => s.text) }));

  return { topics, policies };
}
