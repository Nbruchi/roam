// Plain data (no React Native) so src/lib/search can use it anywhere. Icons: ./amenity-icons.ts.
// Keys mirror the Sanity schema (studio/schemaTypes/shared/options.ts).

export const AMENITY_KEYS = [
  "hotTub",
  "pool",
  "oceanView",
  "fireplace",
  "wifi",
  "kitchen",
  "parking",
  "workspace",
  "ac",
  "firePit",
  "beachAccess",
  "forestView",
  "mountainView",
  "lakeView",
] as const;

export type AmenityKey = (typeof AMENITY_KEYS)[number];

/** A card highlight: an amenity, or "pets" for pet friendly stays. */
export type HighlightKey = AmenityKey | "pets";

export const AMENITY_LABELS: Record<HighlightKey, string> = {
  hotTub: "Hot Tub",
  pool: "Pool",
  oceanView: "Ocean View",
  fireplace: "Fireplace",
  wifi: "Wi-Fi",
  kitchen: "Kitchen",
  parking: "Parking",
  workspace: "Workspace",
  ac: "A/C",
  firePit: "Fire Pit",
  beachAccess: "Beach Access",
  forestView: "Forest Views",
  mountainView: "Mountain Views",
  lakeView: "Lake Views",
  pets: "Pet Friendly",
};
