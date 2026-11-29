// Plain TS. Every option Jev may choose from is listed here: code owns the options, Jev only says
// whether the sentence wants, avoids, or doesn't mention each one. Used by the search route and by
// the checks that keep query values to known keys.

import { AMENITY_KEYS, type AmenityKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

/** An answer below this probability counts as not mentioned. Tuned in plan 10, step 1. */
export const MIN_PROBABILITY = 0.85;

export const STANCES = ["wanted", "avoided", "not_mentioned"] as const;
export type Stance = (typeof STANCES)[number];

export const STANCE_CRITERIA: Record<Stance, string> = {
  wanted: "The sentence asks for it by name or a direct synonym.",
  avoided:
    "The sentence rejects it by name or a direct synonym (no, without, not, allergic to). Asking for something different or opposite is not avoiding it.",
  not_mentioned: "The sentence does not name it or a direct synonym.",
};

export const TYPE_OPTIONS: Record<PropertyType, string> = {
  cabin: "a cabin (also A-frame, log home)",
  beach: "a beach house (also beachfront, seaside, oceanfront home)",
  city: "a city stay (also loft, downtown home)",
  villa: "a villa",
  apartment: "an apartment (also flat, condo, studio)",
  unique: "a unique stay (also treehouse, yurt, tiny home, dome, glamping, houseboat)",
  farm: "a farm stay (also ranch, farmhouse, barn, vineyard stay)",
  lodge: "a lodge (also chalet, ski lodge, mountain lodge)",
};

export const AMENITY_OPTIONS: Record<AmenityKey, string> = {
  hotTub: "a hot tub (also jacuzzi, spa)",
  pool: "a pool (also swimming pool)",
  oceanView: "an ocean view (also sea view)",
  fireplace: "a fireplace (also wood stove)",
  wifi: "wifi (also internet)",
  kitchen: "a kitchen",
  parking: "parking (also garage)",
  workspace: "a workspace (also desk, work from home)",
  ac: "air conditioning (also A/C)",
  firePit: "a fire pit",
  beachAccess: "beach access (also private beach)",
  forestView: "a forest view (also woods view)",
  mountainView: "a mountain view",
  lakeView: "a lake view (also lakeside, lakefront)",
};

export const PETS_OPTION = "bringing pets (also pet friendly, dogs, cats)";

/** The live data's `vibe` tags (checked with GROQ on 2026-11-29). Vibes rank; they never filter. */
export const VIBES = [
  "quiet", "cozy", "secluded", "romantic", "luxury", "modern", "rustic", "stylish", "charming",
  "relaxing", "lively", "walkable", "family", "budget", "sunny", "snow", "tropical", "coastal",
  "desert", "forest", "lake", "mountain", "garden", "wine", "views", "industrial", "plants", "autumn",
] as const;
export type Vibe = (typeof VIBES)[number];

export const PROPERTY_TYPES = Object.keys(TYPE_OPTIONS) as PropertyType[];
export { AMENITY_KEYS };

export const isPropertyType = (v: unknown): v is PropertyType => PROPERTY_TYPES.includes(v as PropertyType);
export const isAmenity = (v: unknown): v is AmenityKey => (AMENITY_KEYS as readonly unknown[]).includes(v);
export const isVibe = (v: unknown): v is Vibe => (VIBES as readonly unknown[]).includes(v);

/** What each number in the sentence may mean. Code keeps the value; Jev picks one of these. */
export const NUMBER_MEANINGS = {
  maxPricePerNight: "The highest price per night the guest will pay.",
  minPricePerNight: "The lowest price per night the guest wants.",
  totalBudget: "The total budget for the whole stay.",
  nights: "How many nights the stay lasts.",
  guests: "How many people are staying.",
  bedrooms: "How many bedrooms the guest needs.",
  other: "Anything else: a date, a count of pets, a year, a distance.",
} as const;
export type NumberMeaning = keyof typeof NUMBER_MEANINGS;

/** Sane ranges. A value outside its range is dropped. */
export const RANGES = {
  price: [1, 100_000],
  guests: [1, 50],
  bedrooms: [1, 20],
  nights: [1, 60],
} as const;

export const inRange = (n: number, [min, max]: readonly [number, number]) => Number.isInteger(n) && n >= min && n <= max;
