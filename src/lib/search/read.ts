// Plain TS. Turns Jev's answers into Filters. Jev only picked among options code gave it; this file
// applies the probability threshold, resolves conflicts, keeps code's own number values, and drops
// anything out of range. Pure, so the route and the checks share it.

import type { AmenityKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

import type { NumberMention } from "./numbers";
import {
  AMENITY_KEYS,
  MIN_PROBABILITY,
  PROPERTY_TYPES,
  RANGES,
  VIBES,
  inRange,
  type NumberMeaning,
  type Stance,
} from "./options";
import { emptyFilters, type Filters } from "./parse";

/** One answer as `experimental_decide` returns it for a choice question. */
export type ChoiceAnswer = { choice: string; probabilities: Record<string, number> };
export type Answers = Record<string, ChoiceAnswer | undefined>;

/** Question ids, shared with the code that builds the questions. */
export const questionId = {
  type: (t: PropertyType) => `type_${t}`,
  amenity: (a: AmenityKey) => `amenity_${a}`,
  pets: "pets",
  vibe: (v: string) => `vibe_${v}`,
};

/** What the reading dropped, for logs and the response. Never shown word for word to guests. */
export type Ignored = { reason: string; raw?: string };

function stanceOf(a: ChoiceAnswer | undefined): { stance: Stance; p: number } {
  if (!a) return { stance: "not_mentioned", p: 0 };
  const p = a.probabilities[a.choice] ?? 0;
  if (p < MIN_PROBABILITY) return { stance: "not_mentioned", p };
  return { stance: a.choice as Stance, p };
}

export function toFilters(
  answers: Answers,
  numbers: NumberMention[],
  place: string | undefined,
): { filters: Filters; ignored: Ignored[] } {
  const f = emptyFilters();
  const ignored: Ignored[] = [];
  f.place = place;

  // Types: the most likely wanted type wins (the filter sheet holds one); avoided ones all count.
  let best: { type: PropertyType; p: number } | undefined;
  for (const t of PROPERTY_TYPES) {
    const { stance, p } = stanceOf(answers[questionId.type(t)]);
    if (stance === "wanted" && (!best || p > best.p)) best = { type: t, p };
    if (stance === "avoided") f.avoidTypes.push(t);
  }
  if (best) {
    f.type = best.type;
    f.avoidTypes = f.avoidTypes.filter((t) => t !== best.type);
  }

  for (const a of AMENITY_KEYS) {
    const { stance } = stanceOf(answers[questionId.amenity(a)]);
    if (stance === "wanted") f.amenities.push(a);
    if (stance === "avoided") f.avoidAmenities.push(a);
  }

  const pets = stanceOf(answers[questionId.pets]).stance;
  if (pets === "wanted" || pets === "avoided") f.pets = pets;

  for (const v of VIBES) {
    const { stance } = stanceOf(answers[questionId.vibe(v)]);
    if (stance === "wanted") f.soft.push(v);
    if (stance === "avoided") f.avoidSoft.push(v);
  }

  // Numbers: Jev picks a meaning; the value is code's. The most likely number per meaning wins.
  const byMeaning = new Map<NumberMeaning, { value: number; p: number; raw: string }>();
  for (const n of numbers) {
    const a = answers[n.id];
    if (!a) continue;
    const meaning = a.choice as NumberMeaning;
    const p = a.probabilities[a.choice] ?? 0;
    if (meaning === "other") continue;
    if (p < MIN_PROBABILITY) {
      ignored.push({ reason: `unsure what the number means (${meaning} ${p.toFixed(2)})`, raw: n.raw });
      continue;
    }
    const prev = byMeaning.get(meaning);
    if (prev) ignored.push({ reason: `second ${meaning}`, raw: p > prev.p ? prev.raw : n.raw });
    if (!prev || p > prev.p) byMeaning.set(meaning, { value: n.value, p, raw: n.raw });
  }
  const take = (m: NumberMeaning, range: readonly [number, number]) => {
    const hit = byMeaning.get(m);
    if (!hit) return undefined;
    if (inRange(hit.value, range)) return hit.value;
    ignored.push({ reason: `${m} out of range`, raw: hit.raw });
    return undefined;
  };

  f.maxPrice = take("maxPricePerNight", RANGES.price);
  f.minPrice = take("minPricePerNight", RANGES.price);
  f.guests = take("guests", RANGES.guests);
  f.bedrooms = take("bedrooms", RANGES.bedrooms);
  const total = take("totalBudget", RANGES.price);
  const nights = take("nights", RANGES.nights);
  if (total !== undefined) {
    if (nights !== undefined) {
      const perNight = Math.floor(total / nights);
      // A per-night price the guest named wins over one worked out from a total.
      if (f.maxPrice === undefined && inRange(perNight, RANGES.price)) f.maxPrice = perNight;
    } else ignored.push({ reason: "total budget without a number of nights", raw: byMeaning.get("totalBudget")?.raw });
  }
  if (f.minPrice !== undefined && f.maxPrice !== undefined && f.minPrice > f.maxPrice) {
    ignored.push({ reason: "min price above max price", raw: byMeaning.get("minPricePerNight")?.raw });
    f.minPrice = undefined;
  }

  return { filters: f, ignored };
}
