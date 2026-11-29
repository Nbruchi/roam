// Builds the 70 new stays from the drafts in seed-stays-*.ts. Photos are assigned by rule from the
// scene-tagged library (cover and one setting shot in the stay's `look`, then neutral or matching
// interiors), and `seed.ts` re-checks every photo against the stay's allowed scenes.
import {
  PHOTO_NAMES,
  photo,
  rules,
  stays as baseStays,
  type PhotoName,
  type Scene,
  type SeedStay,
} from './seed-data'
import {MORE_META} from './seed-photos-more'
import {cabinDrafts, lodgeDrafts} from './seed-stays-cabins'
import {beachDrafts, villaDrafts} from './seed-stays-warm'
import {apartmentDrafts, cityDrafts} from './seed-stays-urban'
import {farmDrafts, uniqueDrafts} from './seed-stays-unique'

export type Draft = {
  slug: string
  title: string
  type: SeedStay['propertyType']
  city: string
  state: string
  /** The scene this stay's photos show. */
  look: Scene
  price: number
  clean: number
  guests: number
  br: number
  beds: number
  ba: number
  pets: boolean
  rating: number
  reviews: number
  amenities: string[]
  highlights: string[]
  desc: string
  around: string
  vibe: string[]
  host: SeedStay['host']
  policy: SeedStay['cancellationPolicy']
  rules: {extra: string[]; checkInTime?: string; additionalOnly?: boolean}
  facts: string[]
}

export const drafts: Draft[] = [
  ...cabinDrafts,
  ...lodgeDrafts,
  ...villaDrafts,
  ...beachDrafts,
  ...cityDrafts,
  ...apartmentDrafts,
  ...uniqueDrafts,
  ...farmDrafts,
]

export const MORE_FACTS: Record<string, string[]> = Object.fromEntries(drafts.map((d) => [d.slug, d.facts]))

// ---------- Photo assignment ----------

const isInterior = (n: string) => /^(living|bed|kitchen|bath)/.test(n)
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

type Meta = {role: 'cover' | 'setting' | 'interior'; fits: string[]}
const metaOf = (n: PhotoName): Meta => {
  const m = (MORE_META as unknown as Record<string, Meta>)[n]
  if (m) return m
  return {role: isInterior(n) ? 'interior' : 'cover', fits: []}
}

// Reviewed and rejected: skylines and window views that read as non-US cities, houseboats from
// other countries, and photos with people as the subject.
const DENY = new Set<string>([
  'ci1Photo', 'ci3Photo', 'ci7Photo', 'ci10Photo', 'ci13Photo', 'bd8Photo',
  'hb2Photo', 'hb4Photo', 'hb7Photo', 'ci6Photo', 'lodge10Photo',
])
const ALL = PHOTO_NAMES.filter((n) => !DENY.has(n))

// Hand-picked sets for stays the rules can't match well (domes, yurts, treehouses, trailers, houseboats).
const MANUAL: Record<string, PhotoName[]> = {
  'treehouse-hood-river': ['unique4Photo', 'unique13Photo', 'unique15Photo', 'int6Photo', 'tiny9Photo'],
  'geodesic-dome-joshua-tree': ['gl9Photo', 'unique5Photo', 'ad9Photo', 'de1Photo', 'bedCozy'],
  'mountain-yurt-taos': ['gl10Photo', 'gl12Photo', 'bd7Photo', 'bd14Photo', 'bedWhite'],
  'tiny-house-bozeman': ['unique3Photo', 'tiny3Photo', 'tiny2Photo', 'tiny5Photo', 'tiny10Photo'],
  'houseboat-sausalito': ['hb1Photo', 'hb3Photo', 'hb9Photo', 'kitchenWhite', 'bedWhite'],
  'glamping-tent-moab': ['gl4Photo', 'redRocks', 'ad2Photo', 'gl12Photo', 'bedCozy'],
  'airstream-marfa': ['gl3Photo', 'ad14Photo', 'ad9Photo', 'de1Photo', 'tiny13Photo'],
}

// Domes, yurts, tiny houses, and houseboats belong to unique stays only. Skylines only go to big-city
// stays: a Charleston townhouse shouldn't open with a glass skyline.
const UNIQUE_ONLY = /^(tiny|unique|gl|hb)\d/
const SKYLINE = /^sk\d/
const BIG_CITY = new Set([
  'east-village-one-bedroom', 'gold-coast-apartment-chicago', 'nob-hill-flat-san-francisco',
  'gulch-condo-nashville', 'brickell-apartment-miami', 'warehouse-loft-minneapolis',
  'bungalow-denver', 'crossroads-apartment-kansas-city', 'third-ward-loft-milwaukee',
  'fells-point-flat-baltimore',
])

function assign(d: Draft, used: Map<PhotoName, number>): PhotoName[] {
  if (MANUAL[d.slug]) return MANUAL[d.slug]
  const allowed = (n: PhotoName) =>
    !(UNIQUE_ONLY.test(n) && d.type !== 'unique') && !(SKYLINE.test(n) && !BIG_CITY.has(d.slug))
  const scenes: Scene[] = [d.look, 'neutral']
  const fitsType = (n: PhotoName) => {
    const m = metaOf(n)
    return m.fits.length === 0 || m.fits.includes(d.type)
  }
  const pick = (pool: PhotoName[]) => {
    // Least used first; ties broken by a hash of the slug so stays don't all take the same one.
    const sorted = [...pool].sort(
      (a, b) =>
        (used.get(a) ?? 0) - (used.get(b) ?? 0) || (hash(d.slug + a) % 1000) - (hash(d.slug + b) % 1000),
    )
    return sorted[0]
  }
  const chosen: PhotoName[] = []
  const take = (pool: PhotoName[]) => {
    const n = pick(pool.filter((p) => !chosen.includes(p)))
    if (n) {
      chosen.push(n)
      used.set(n, (used.get(n) ?? 0) + 1)
    }
  }
  const inScene = (n: PhotoName) => photo(n).scene === d.look
  const covers = ALL.filter((n) => allowed(n) && !isInterior(n) && metaOf(n).role === 'cover' && inScene(n) && fitsType(n))
  const settings = ALL.filter((n) => allowed(n) && metaOf(n).role === 'setting' && inScene(n))
  const interiors = ALL.filter((n) => metaOf(n).role === 'interior' && allowed(n) && scenes.includes(photo(n).scene) && fitsType(n))
  // Cover: prefer ones no stay uses yet (covers of the first 30 count as used).
  take(covers.filter((n) => !used.get(n)))
  if (!chosen.length) take(covers)
  // Second shot: a setting in the scene, or any cover in the scene no stay has used yet.
  take([...settings, ...ALL.filter((n) => allowed(n) && !isInterior(n) && metaOf(n).role === 'cover' && inScene(n) && fitsType(n) && !used.get(n))])
  while (chosen.length < 5) {
    const before = chosen.length
    take(interiors)
    if (chosen.length === before) break
  }
  return chosen
}

const used = new Map<PhotoName, number>()
for (const s of baseStays) for (const n of s.photos) used.set(n, (used.get(n) ?? 0) + 1)

export const moreStays: SeedStay[] = drafts.map((d) => ({
  slug: d.slug,
  title: d.title,
  propertyType: d.type,
  city: d.city,
  state: d.state,
  pricePerNight: d.price,
  cleaningFee: d.clean,
  maxGuests: d.guests,
  bedrooms: d.br,
  beds: d.beds,
  bathrooms: d.ba,
  petsAllowed: d.pets,
  amenities: d.amenities,
  highlights: d.highlights,
  rating: d.rating,
  reviewCount: d.reviews,
  description: d.desc,
  surroundings: d.around,
  vibe: d.vibe,
  photos: assign(d, used),
  scenes: [...new Set<Scene>([d.look, 'neutral', ...(MANUAL[d.slug] ?? []).map((n) => photo(n).scene)])],
  host: d.host,
  cancellationPolicy: d.policy,
  houseRules: rules({
    ...(d.rules.checkInTime ? {checkInTime: d.rules.checkInTime} : {}),
    additionalRules: d.rules.extra,
  }),
}))
