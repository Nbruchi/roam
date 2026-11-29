import { AMENITY_KEYS, type AmenityKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

/**
 * Hard constraints filter; soft words only rank. Prices, guest counts, and places are
 * parsed here in code, never guessed.
 */
export type Filters = {
  type?: PropertyType;
  /** Two-letter state code or a city name. */
  place?: string;
  maxPrice?: number;
  guests?: number;
  pets?: boolean;
  amenities: AmenityKey[];
  soft: string[];
};

export const emptyFilters = (): Filters => ({ amenities: [], soft: [] });

export const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID",
  illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
  "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
  tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

// Most specific first: in "beach villa" the type is villa and "beach" stays a soft word.
const TYPE_WORDS: [RegExp, PropertyType][] = [
  [/\b(villas?)\b/, "villa"],
  [/\b(cabins?|a-?frames?|lodges?)\b/, "cabin"],
  [/\b(city|apartments?|lofts?|downtown|flats?|urban)\b/, "city"],
  [/\b(beach(es|front)?|coast(al)?|seaside|oceanfront)\b/, "beach"],
];

const AMENITY_WORDS: Record<AmenityKey, RegExp> = {
  hotTub: /\b(hot ?tubs?|jacuzzis?|spa)\b/,
  pool: /\b(pools?|swimming)\b/,
  oceanView: /\b(ocean|sea) ?views?\b/,
  fireplace: /\b(fireplaces?|wood ?stoves?)\b/,
  wifi: /\b(wi-?fi|internet)\b/,
  kitchen: /\b(kitchens?)\b/,
  parking: /\b(parking|garage)\b/,
  workspace: /\b(workspace|desk|work from)\b/,
  ac: /\b(a\/?c|air ?con(ditioning)?)\b/,
  firePit: /\b(fire ?pits?)\b/,
  beachAccess: /\b(beach access|private beach)\b/,
  forestView: /\b(forest|woods?|woodland) ?views?\b/,
  mountainView: /\bmountain ?views?\b/,
  lakeView: /\b(lake ?views?|lakeside|lakefront)\b/,
};

const PETS = /\b(pets?( friendly)?|pet-friendly|dogs?|cats?|puppy)\b/;

const STOPWORDS = new Set(
  "a an the and or with for in on at to of near by from under below less than max up per night nights a-night stay stays place places home house that is are my our me we i want looking some any very really which who has have something somewhere anywhere spot nice good great".split(
    " ",
  ),
);

/** Cities the data knows about, lowercased → canonical. Passed in so parse stays data-agnostic. */
export function parse(text: string, knownCities: string[] = []): Filters {
  let rest = ` ${text.toLowerCase()} `;
  const f = emptyFilters();
  const take = (re: RegExp) => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };

  // Price before guests so "$300 for 4" keeps both.
  const price =
    take(/\b(?:under|below|less than|max(?:imum)?|up to|at most|no more than)\s*\$?\s*(\d{2,5})\b(?:\s*(?:a|per|\/)\s*night)?/) ??
    take(/\$\s*(\d{2,5})\b(?:\s*(?:a|per|\/)\s*night)?/) ??
    take(/\b(\d{2,5})\s*(?:\/|a|per)\s*night\b/);
  if (price) f.maxPrice = Number(price[1]);

  const guests = take(/\b(?:for|sleeps)\s+(\d{1,2})\b(?:\s*(?:guests?|people|persons|adults))?/) ?? take(/\b(\d{1,2})\s*(?:guests?|people|persons|adults)\b/);
  if (guests) f.guests = Number(guests[1]);

  for (const key of AMENITY_KEYS) {
    if (take(AMENITY_WORDS[key])) f.amenities.push(key);
  }

  if (take(PETS)) {
    f.pets = true;
    take(/\b(friendly)\b/);
  }

  for (const [re, type] of TYPE_WORDS) {
    if (take(re)) {
      f.type = type;
      break;
    }
  }

  // Place: longest names first so "new york" beats "york".
  const places: [string, string][] = [
    ...Object.entries(STATES),
    ...Object.values(STATES).map((code) => [code.toLowerCase(), code] as [string, string]),
    ...knownCities.map((c) => [c.toLowerCase(), c] as [string, string]),
  ].sort((a, b) => b[0].length - a[0].length);
  for (const [name, canonical] of places) {
    // Two-letter codes only count after "in" so "or"/"in"/"me" stay ordinary words.
    const re = name.length === 2 ? new RegExp(`\\bin ${name}\\b`) : new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    if (take(re)) {
      f.place = canonical;
      break;
    }
  }

  f.soft = Array.from(
    new Set(
      rest
        .split(/[^a-z-]+/)
        .map((w) => w.replace(/^-+|-+$/g, ""))
        .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
    ),
  );
  return f;
}

/** True when nothing narrows or ranks the results. */
export const isEmpty = (f: Filters) =>
  !f.type && !f.place && !f.maxPrice && !f.guests && !f.pets && f.amenities.length === 0 && f.soft.length === 0;
