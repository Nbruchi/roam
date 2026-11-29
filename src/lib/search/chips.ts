import { AMENITY_LABELS, type AmenityKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

import { STATES, type Filters } from "./parse";

export const TYPE_LABELS: Record<PropertyType, string> = {
  cabin: "Cabins",
  beach: "Beach",
  city: "City",
  villa: "Villas",
};

const STATE_NAMES = Object.fromEntries(
  Object.entries(STATES).map(([name, code]) => [code, name.replace(/\b\w/g, (c) => c.toUpperCase())]),
);

export type FilterChip = {
  key: string;
  label: string;
  selected: boolean;
  /** Returns the filters with this chip toggled. */
  toggle: (f: Filters) => Filters;
};

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const without = <T,>(list: T[], item: T) => list.filter((x) => x !== item);

/**
 * One selected chip per active constraint (type, place, price, guests, pets, amenities, soft words),
 * then suggestions that aren't active yet. Toggling never changes the query text.
 */
export function filterChips(f: Filters): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.type) chips.push({ key: "type", label: TYPE_LABELS[f.type], selected: true, toggle: (x) => ({ ...x, type: undefined }) });
  if (f.place)
    chips.push({ key: "place", label: STATE_NAMES[f.place] ?? f.place, selected: true, toggle: (x) => ({ ...x, place: undefined }) });
  if (f.maxPrice)
    chips.push({ key: "price", label: `Under $${f.maxPrice}`, selected: true, toggle: (x) => ({ ...x, maxPrice: undefined }) });
  if (f.guests)
    chips.push({ key: "guests", label: `${f.guests} ${f.guests === 1 ? "guest" : "guests"}`, selected: true, toggle: (x) => ({ ...x, guests: undefined }) });
  if (f.pets) chips.push({ key: "pets", label: "Pet Friendly", selected: true, toggle: (x) => ({ ...x, pets: undefined }) });
  for (const a of f.amenities)
    chips.push({ key: `a-${a}`, label: AMENITY_LABELS[a], selected: true, toggle: (x) => ({ ...x, amenities: without(x.amenities, a) }) });
  for (const w of f.soft)
    chips.push({ key: `s-${w}`, label: capitalize(w), selected: true, toggle: (x) => ({ ...x, soft: without(x.soft, w) }) });

  if (!f.maxPrice) chips.push({ key: "price", label: "Under $300", selected: false, toggle: (x) => ({ ...x, maxPrice: 300 }) });
  if (!f.pets) chips.push({ key: "pets", label: "Pet Friendly", selected: false, toggle: (x) => ({ ...x, pets: true }) });
  if (!f.soft.includes("quiet"))
    chips.push({ key: "s-quiet", label: "Quiet", selected: false, toggle: (x) => ({ ...x, soft: [...x.soft, "quiet"] }) });
  const hotTub: AmenityKey = "hotTub";
  if (!f.amenities.includes(hotTub))
    chips.push({ key: `a-${hotTub}`, label: AMENITY_LABELS.hotTub, selected: false, toggle: (x) => ({ ...x, amenities: [...x.amenities, hotTub] }) });
  return chips;
}
