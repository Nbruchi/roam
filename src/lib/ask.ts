// "Ask about this stay": plain TS, no React Native. Every answer card holds stored text word for
// word: the stay's own data, or Roam policy sentences that /api/ask verified (plan 11). Nothing is
// generated. Jev picks the topics for typed questions; keyword matching here is the fallback when
// the route fails, and chips name their topic directly.

import { AMENITY_KEYS, AMENITY_LABELS, type AmenityKey } from "@/data/amenities";
import { formatTime } from "@/lib/booking/total";
import type { StayDetail } from "@/lib/sanity/types";

/** A Roam policy and the sentences of it that answer a question (mirrors `PolicyAnswer` in ask-read). */
type PolicyAnswer = { title: string; sentences: string[] };

export type TopicKey = "checkIn" | "cancellation" | "pets" | "houseRules" | "guests" | "amenities" | "price";

type Topic = { key: TopicKey; chip: string; question: string; keywords: string[] };

/** Words that name each amenity in a question, beyond its label. */
const AMENITY_WORDS: Record<AmenityKey, string[]> = {
  hotTub: ["hot tub", "hottub", "jacuzzi"],
  pool: ["pool", "swim"],
  oceanView: ["ocean view", "sea view"],
  fireplace: ["fireplace"],
  wifi: ["wifi", "wi-fi", "wi fi", "internet"],
  kitchen: ["kitchen", "cook"],
  parking: ["parking", "park my", "park the"],
  workspace: ["workspace", "desk", "work from"],
  ac: ["a/c", "air con", "aircon", "air-con"],
  firePit: ["fire pit", "firepit"],
  beachAccess: ["beach"],
  forestView: ["forest"],
  mountainView: ["mountain"],
  lakeView: ["lake"],
};

// Chip order, and the order cards appear in when one question hits several topics.
export const TOPICS: Topic[] = [
  {
    key: "checkIn",
    chip: "Check-in",
    question: "When are check-in and checkout?",
    keywords: ["check in", "check-in", "checkin", "checkout", "check-out", "check out", "arriv", "leave", "late", "early", "key"],
  },
  {
    key: "cancellation",
    chip: "Cancellation",
    question: "What's the cancellation policy?",
    keywords: ["cancel", "refund"],
  },
  { key: "pets", chip: "Pets", question: "Can I bring my pet?", keywords: ["pet", "dog", "cat", "animal"] },
  {
    key: "houseRules",
    chip: "House rules",
    question: "What are the house rules?",
    keywords: ["rule", "smok", "part", "quiet", "noise", "event", "loud"],
  },
  {
    key: "guests",
    chip: "Guests",
    question: "How many guests can stay?",
    keywords: ["guest", "people", "person", "sleep", "how many"],
  },
  {
    key: "amenities",
    chip: "Amenities",
    question: "What amenities are there?",
    keywords: ["amenit", ...Object.values(AMENITY_WORDS).flat()],
  },
  {
    key: "price",
    chip: "Price",
    question: "How much does it cost?",
    keywords: ["price", "cost", "fee", "cheap", "night", "pay", "clean", "how much"],
  },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Keywords match at the start of a word: "pet" finds "pets", not "carpet".
const startsWord = (words: string[]) => new RegExp(`(^|[^a-z])(${words.map(escape).join("|")})`, "i");
const topicPatterns = TOPICS.map((t) => ({ key: t.key, pattern: startsWord(t.keywords) }));
const amenityPatterns = AMENITY_KEYS.map((key) => ({ key, pattern: startsWord(AMENITY_WORDS[key]) }));

// Curly apostrophes from the keyboard read the same as straight ones.
const normalize = (text: string) => text.replace(/[’‘]/g, "'");

export function matchTopics(text: string): TopicKey[] {
  const q = normalize(text);
  return topicPatterns.filter((p) => p.pattern.test(q)).map((p) => p.key);
}

/** Amenities a question names by word, so the card answers yes or no for them. */
export function namedAmenities(text: string): AmenityKey[] {
  const q = normalize(text);
  return amenityPatterns.filter((p) => p.pattern.test(q)).map((p) => p.key);
}

export type AnswerRow = { label: string; value: string };

export type AnswerCard = {
  key: string;
  /** Picks the card's icon. Missing on policy and no-answer cards. */
  topic?: TopicKey;
  /** A Roam-wide policy card (shield icon). */
  kind?: "policy";
  title: string;
  rows?: AnswerRow[];
  /** Stored text shown as written (terms, additional rules). */
  paragraphs?: string[];
  /** Amenity labels. */
  tags?: string[];
  /** Missing only on the no-answer card. */
  source?: string;
};

const HOUSE_RULES = "House rules";
const STAY_DETAILS = "Stay details";
const CANCELLATION = "Cancellation policy";

export const NO_ANSWER_KEY = "none";

/** Only the stay's details were checked (a chip, or the route failed). */
export const NO_ANSWER: AnswerCard = {
  key: NO_ANSWER_KEY,
  title: "No answer in this stay's details",
  paragraphs: ["This stay's details don't cover this. Contact Roam support."],
};

/** The stay's details and Roam's policies were both checked. */
export const NO_ANSWER_ANYWHERE: AnswerCard = {
  key: NO_ANSWER_KEY,
  title: "No answer in this stay's details or Roam's policies",
  paragraphs: ["Neither this stay's details nor Roam's policies cover this. Contact Roam support."],
};

/** One card per policy, its sentences exactly as Roam's policy states them. */
export function policyCards(policies: PolicyAnswer[]): AnswerCard[] {
  return policies.map((p) => ({
    key: `policy:${p.title}`,
    kind: "policy",
    title: p.title,
    paragraphs: p.sentences,
    source: `Roam policy · ${p.title}`,
  }));
}

const allowed = (v: boolean) => (v ? "Allowed" : "Not allowed");

function checkInCard(stay: StayDetail): AnswerCard | null {
  const r = stay.houseRules;
  const rows: AnswerRow[] = [];
  if (r?.checkInTime) rows.push({ label: "Check-in", value: formatTime(r.checkInTime) });
  if (r?.checkOutTime) rows.push({ label: "Check-out", value: formatTime(r.checkOutTime) });
  return rows.length ? { key: "checkIn", topic: "checkIn", title: "Check-in and checkout", rows, source: HOUSE_RULES } : null;
}

function cancellationCard(stay: StayDetail): AnswerCard | null {
  const p = stay.cancellation;
  if (!p) return null;
  const days = p.fullRefundDaysBefore;
  return {
    key: "cancellation",
    topic: "cancellation",
    title: p.headline,
    paragraphs: [p.summary, `Full refund up to ${days} ${days === 1 ? "day" : "days"} before check-in.`, p.terms],
    source: CANCELLATION,
  };
}

function houseRulesCard(stay: StayDetail): AnswerCard | null {
  const r = stay.houseRules;
  if (!r) return null;
  const rows: AnswerRow[] = [];
  if (r.quietHoursStart && r.quietHoursEnd) {
    rows.push({ label: "Quiet hours", value: `${formatTime(r.quietHoursStart)} to ${formatTime(r.quietHoursEnd)}` });
  }
  if (r.smokingAllowed !== undefined) rows.push({ label: "Smoking", value: allowed(r.smokingAllowed) });
  if (r.partiesAllowed !== undefined) rows.push({ label: "Parties and events", value: allowed(r.partiesAllowed) });
  rows.push({ label: "Pets", value: allowed(stay.petsAllowed) });
  return {
    key: "houseRules",
    topic: "houseRules",
    title: "House rules",
    rows,
    paragraphs: r.additionalRules?.length ? r.additionalRules : undefined,
    source: HOUSE_RULES,
  };
}

function amenitiesCard(stay: StayDetail, text: string): AnswerCard | null {
  const named = namedAmenities(text);
  if (named.length) {
    return {
      key: "amenities",
      topic: "amenities",
      title: "Amenities",
      rows: named.map((a) => ({ label: AMENITY_LABELS[a], value: stay.amenities.includes(a) ? "Yes" : "Not listed" })),
      source: STAY_DETAILS,
    };
  }
  if (!stay.amenities.length) return null;
  return {
    key: "amenities",
    topic: "amenities",
    title: "Amenities",
    tags: stay.amenities.map((a) => AMENITY_LABELS[a]),
    source: STAY_DETAILS,
  };
}

/**
 * One card per topic, in TOPICS order, then one per policy. `policies` is undefined when Roam's
 * policies weren't checked. A no-answer card is added once when nothing answered, or when a topic
 * had no data and no policy answered either.
 */
export function answerCards(stay: StayDetail, topics: TopicKey[], text: string, policies?: PolicyAnswer[]): AnswerCard[] {
  const cards: AnswerCard[] = [];
  let missing = topics.length === 0;
  for (const { key } of TOPICS) {
    if (!topics.includes(key)) continue;
    let card: AnswerCard | null = null;
    switch (key) {
      case "checkIn":
        card = checkInCard(stay);
        break;
      case "cancellation":
        card = cancellationCard(stay);
        break;
      case "pets":
        card = { key, topic: key, title: "Pets", rows: [{ label: "Pets", value: allowed(stay.petsAllowed) }], source: STAY_DETAILS };
        break;
      case "houseRules":
        card = houseRulesCard(stay);
        break;
      case "guests":
        card = {
          key,
          topic: key,
          title: "Guests",
          rows: [{ label: "Maximum", value: `Up to ${stay.maxGuests} ${stay.maxGuests === 1 ? "guest" : "guests"}` }],
          source: STAY_DETAILS,
        };
        break;
      case "amenities":
        card = amenitiesCard(stay, text);
        break;
      case "price":
        card = {
          key,
          topic: key,
          title: "Price",
          rows: [
            { label: "Per night", value: `$${stay.pricePerNight}` },
            { label: "Cleaning fee", value: `$${stay.cleaningFee}` },
          ],
          source: STAY_DETAILS,
        };
        break;
    }
    if (card) cards.push(card);
    else missing = true;
  }
  const fromPolicies = policyCards(policies ?? []);
  cards.push(...fromPolicies);
  if (missing && fromPolicies.length === 0) cards.push(policies ? NO_ANSWER_ANYWHERE : NO_ANSWER);
  return cards;
}
