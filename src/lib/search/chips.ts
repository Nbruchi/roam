import { AMENITY_LABELS, type AmenityKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

import { STATES, type Filters } from "./parse";

export const TYPE_LABELS: Record<PropertyType, string> = {
  cabin: "Cabins",
  beach: "Beach",
  city: "City",
  villa: "Villas",
  apartment: "Apartments",
  unique: "Unique stays",
  farm: "Farms",
  lodge: "Lodges",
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
 * One selected chip per active constraint (wanted and avoided types, place, prices, guests,
 * bedrooms, pets, amenities, vibes), then suggestions that aren't active yet. Toggling never
 * changes the query text.
 */
export function filterChips(f: Filters): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.type) chips.push({ key: "type", label: TYPE_LABELS[f.type], selected: true, toggle: (x) => ({ ...x, type: undefined }) });
  for (const t of f.avoidTypes)
    chips.push({ key: `nt-${t}`, label: `No ${TYPE_LABELS[t].toLowerCase()}`, selected: true, toggle: (x) => ({ ...x, avoidTypes: without(x.avoidTypes, t) }) });
  if (f.place)
    chips.push({ key: "place", label: STATE_NAMES[f.place] ?? f.place, selected: true, toggle: (x) => ({ ...x, place: undefined }) });
  if (f.minPrice)
    chips.push({ key: "minPrice", label: `Over $${f.minPrice}`, selected: true, toggle: (x) => ({ ...x, minPrice: undefined }) });
  if (f.maxPrice)
    chips.push({ key: "price", label: `Under $${f.maxPrice}`, selected: true, toggle: (x) => ({ ...x, maxPrice: undefined }) });
  if (f.guests)
    chips.push({ key: "guests", label: `${f.guests} ${f.guests === 1 ? "guest" : "guests"}`, selected: true, toggle: (x) => ({ ...x, guests: undefined }) });
  if (f.bedrooms)
    chips.push({ key: "bedrooms", label: `${f.bedrooms}+ ${f.bedrooms === 1 ? "bedroom" : "bedrooms"}`, selected: true, toggle: (x) => ({ ...x, bedrooms: undefined }) });
  if (f.pets === "wanted") chips.push({ key: "pets", label: "Pet Friendly", selected: true, toggle: (x) => ({ ...x, pets: undefined }) });
  if (f.pets === "avoided") chips.push({ key: "pets", label: "No pets", selected: true, toggle: (x) => ({ ...x, pets: undefined }) });
  for (const a of f.amenities)
    chips.push({ key: `a-${a}`, label: AMENITY_LABELS[a], selected: true, toggle: (x) => ({ ...x, amenities: without(x.amenities, a) }) });
  for (const a of f.avoidAmenities)
    chips.push({ key: `na-${a}`, label: `No ${AMENITY_LABELS[a].toLowerCase()}`, selected: true, toggle: (x) => ({ ...x, avoidAmenities: without(x.avoidAmenities, a) }) });
  for (const w of f.soft)
    chips.push({ key: `s-${w}`, label: capitalize(w), selected: true, toggle: (x) => ({ ...x, soft: without(x.soft, w) }) });
  for (const w of f.avoidSoft)
    chips.push({ key: `ns-${w}`, label: `Not ${w}`, selected: true, toggle: (x) => ({ ...x, avoidSoft: without(x.avoidSoft, w) }) });

  if (!f.maxPrice) chips.push({ key: "price", label: "Under $300", selected: false, toggle: (x) => ({ ...x, maxPrice: 300 }) });
  if (!f.pets) chips.push({ key: "pets", label: "Pet Friendly", selected: false, toggle: (x) => ({ ...x, pets: "wanted" }) });
  if (!f.soft.includes("quiet") && !f.avoidSoft.includes("quiet"))
    chips.push({ key: "s-quiet", label: "Quiet", selected: false, toggle: (x) => ({ ...x, soft: [...x.soft, "quiet"] }) });
  const hotTub: AmenityKey = "hotTub";
  if (!f.amenities.includes(hotTub) && !f.avoidAmenities.includes(hotTub))
    chips.push({ key: `a-${hotTub}`, label: AMENITY_LABELS.hotTub, selected: false, toggle: (x) => ({ ...x, amenities: [...x.amenities, hotTub] }) });
  return chips;
}
