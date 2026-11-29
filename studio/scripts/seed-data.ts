// Seed content for `scripts/seed.ts`. Plain data: every document is matched by its slug on rerun.
// Photos are Unsplash images, checked by eye on a contact sheet. Interior shots repeat across stays.

import {MORE_PHOTOS} from './seed-photos-more'

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?w=1600&q=80`

/**
 * What a photo shows. A stay may only use photos whose scene it allows (see `allowedScenes`), so a
 * woods cabin can't get a skyline or a desert villa a forest view. Interiors are `neutral` unless a
 * window shows a place; those carry that place's scene.
 */
export type Scene =
  | 'forest' | 'mountain' | 'lake' | 'countryside' | 'desert' | 'coast' | 'tropical' | 'warm'
  | 'suburb' | 'city' | 'neutral'

/** Named photos: [Unsplash id, alt text, scene]. */
const BASE_PHOTOS = {
  // Covers
  modernCabin: ['1568605114967-8130f3a36994', 'Glass-fronted wooden cabin lit up at dusk among tall pines', 'forest'],
  malibuVilla: ['1600596542815-ffad4c1539a9', 'White modern villa with a long blue pool', 'warm'],
  aFrame: ['1587061949409-02df41d5e562', 'Wooden cabin under tall redwood trees', 'forest'],
  healdsburgHome: ['1600585154340-be6161a56a0c', 'Architect-designed home with large windows and a lawn at dusk', 'countryside'],
  tahoeCabin: ['1470770841072-f978cf4d019e', 'Cabin on stilts over a still mountain lake', 'lake'],
  pineCabin: ['1449158743715-0a90ebb6d2d8', 'Small log cabin in a pine forest clearing', 'forest'],
  lagunaHouse: ['1564013799919-ab600027ffc6', 'Two-story white house with porches and a pool', 'coast'],
  carmelRetreat: ['1571896349842-33c89424de2d', 'Low glass house beside a tiled pool at dusk', 'coast'],
  palmSpringsVilla: ['1613490493576-7fde63acd811', 'Midcentury modern villa with a striped pool', 'desert'],
  silverLakeLoft: ['1502672260266-1c1ef2d93688', 'Bright living room full of plants with a desk by the window', 'neutral'],
  hayesLoft: ['1501183638710-841dd1904471', 'Skylit living room with a fireplace and grey sofa', 'neutral'],
  breckLodge: ['1510798831971-661eb04b3739', 'Timber lodge glowing beside a snowy pond', 'mountain'],
  hoodCabin: ['1542718610-a1d656d1884c', 'Dark cabin on a ridge at sunset', 'mountain'],
  keysBungalow: ['1499793983690-e29da59ef1c2', 'Thatched bungalow on a dock over turquoise water', 'tropical'],
  brooklynApt: ['1522708323590-d24dbb6b0267', 'Sunny apartment living room with a dining table', 'neutral'],
  austinFlat: ['1505691938895-1758d7feb511', 'Calm bright living room with white sofa', 'neutral'],
  scottsdaleVilla: ['1580587771525-78b9dba3b914', 'Modern villa with an infinity pool', 'desert'],
  montecitoVilla: ['1512917774080-9991f1c4c750', 'White villa with a pool behind palms', 'warm'],
  chelanBoathouse: ['1482192505345-5655af888cc4', 'Wooden boathouse cabin on a lake below mountains', 'lake'],
  smokiesLogHome: ['1558036117-15d82a90b9b1', 'Log home on a grassy hill at sunset', 'countryside'],
  ashevilleCottage: ['1480074568708-e7b720bb3f09', 'White cottage with a red door and picket fence in autumn', 'countryside'],
  kiheiLodge: ['1566073771259-6a8506099945', 'Wooden beach lodge with a curved pool and loungers', 'tropical'],
  sanibelCottage: ['1583608205776-bfd35f0d9f83', 'Grey beach cottage with a porch under palm trees', 'coast'],
  cannonCottage: ['1510627489930-0c1b0bfb6785', 'Blue shingled cottage behind a white picket fence', 'suburb'],
  ojaiVilla: ['1416331108676-a22ccb276e35', 'Spanish-style villa around a lit pool at night', 'warm'],
  lakeAustinVilla: ['1602343168117-bb8ffe3e2e9f', 'Two-story modern villa facing a large pool', 'warm'],
  ranchoMirageHouse: ['1582268611958-ebfd161ef9cf', 'Glass pool house with an open living room', 'desert'],
  seattleStudio: ['1524758631624-e2822e304c36', 'Light studio with grey chairs and a black floor lamp', 'neutral'],
  chicagoLoft: ['1536376072261-38c75010e6c9', 'Brick loft with a big bookshelf and a green sofa', 'neutral'],
  midtownHighRise: ['1564078516393-cf04bd966897', 'High-rise living room with tall windows at dusk', 'city'],

  // Settings
  mountainLake: ['1476514525535-07fb3b4ae5f1', 'Wooden boat on a clear mountain lake', 'lake'],
  mountainDeck: ['1596394516093-501ba68a0ba6', 'Outdoor bed on a deck above a mountain lake', 'mountain'],
  alpineCabin: ['1587381420270-3e1a5b9e6904', 'Log cabin below snowy peaks', 'mountain'],
  cliffCabin: ['1506974210756-8e1b8985d348', 'Log cabin beneath rocky cliffs and pines', 'mountain'],
  redRocks: ['1500530855697-b586d89ba3ee', 'Road winding through red rock desert', 'desert'],
  porch: ['1560184897-ae75f418493e', 'Blue porch with wicker chairs and a swing', 'suburb'],
  beachSunrise: ['1507525428034-b723cf961d3e', 'Gentle waves on a sandy beach at sunrise', 'coast'],
  palmBeach: ['1519046904884-53103b34b206', 'White sand beach with a palm tree and umbrella', 'tropical'],
  coveCoast: ['1510414842594-a61c69b5ae57', 'Turquoise cove below a rocky coastline', 'coast'],
  beachSunset: ['1473116763249-2faaef81ccda', 'Sun setting over a calm beach', 'coast'],
  clearWater: ['1502784444187-359ac186c5bb', 'Two paddleboards on clear turquoise water', 'tropical'],
  tropicalPool: ['1610641818989-c2051b5e2cfd', 'Infinity pool framed by palm trees', 'tropical'],
  resortPool: ['1520250497591-112f2f40a3f4', 'Pool among palms with mountains behind', 'tropical'],
  cabanaPool: ['1571003123894-1f0594d2b5d9', 'Poolside cabanas at sunset', 'tropical'],
  gardenPool: ['1576013551627-0cc20b96c2a7', 'Pool in a walled garden with cypress trees', 'warm'],
  poolDeck: ['1575517111478-7f6afd0973db', 'Wooden pool deck with loungers and an open living room', 'coast'],
  palmVillaDusk: ['1551882547-ff40c63fe5fa', 'White villa and palms reflected in a pool at dusk', 'warm'],
  chicagoSkyline: ['1477959858617-67f85cf4f1df', 'Chicago skyline along the lake', 'city'],
  nySkyline: ['1534430480872-3498386e7856', 'Manhattan skyline at sunset', 'city'],
  nyStreet: ['1449824913935-59a10b8d2000', 'Midtown Manhattan avenue lined with towers', 'city'],
  brooklynSkyline: ['1514565131-fce0801e5785', 'Lower Manhattan skyline across the water at dusk', 'city'],
  cityTownhouse: ['1494526585095-c41746248156', 'Modern townhouse entrance lit at dusk', 'city'],
  apartmentBlock: ['1515263487990-61b07816b324', 'Modern apartment building with black window frames', 'city'],

  // Living rooms
  livingWoodWall: ['1600607687939-ce8a6c25118c', 'Open living room with a wood-panel wall and white sofa', 'neutral'],
  livingStairs: ['1600566753086-00f18fb6b3ea', 'Living room with a wooden staircase and grey sofa', 'neutral'],
  livingLeather: ['1600210492486-724fe5c67fb0', 'Living room with leather sofa and gallery wall', 'neutral'],
  livingBeams: ['1600210491892-03d54c0aaf87', 'Living room with wooden beams and arched windows', 'neutral'],
  livingSunroom: ['1560448204-e02f11c3d0e2', 'Sunroom living area with fireplace and city views', 'suburb'],
  livingYellowChair: ['1586023492125-27b2c045efd7', 'Yellow armchair beside a floor lamp', 'neutral'],
  livingDining: ['1560185007-cde436f6a4d0', 'Dining table in a bay window with pendant lights', 'suburb'],
  livingBlueSofa: ['1493809842364-78817add7ffb', 'Bright room with a blue sofa and plants', 'neutral'],
  livingMinimal: ['1513694203232-719a280e022f', 'Minimal room with a black sofa and white dresser', 'neutral'],
  livingGreenSofa: ['1555041469-a586c61ea9bc', 'Green velvet sofa against a white wall', 'neutral'],
  livingTealOpen: ['1554995207-c18c203602cb', 'Open-plan living room with a tan leather sofa', 'neutral'],
  livingCoffered: ['1598928506311-c55ded91a20c', 'Formal living room with a coffered ceiling', 'neutral'],
  livingIndoorOutdoor: ['1604014237800-1c9102c219da', 'Living room opening onto a deck', 'warm'],
  livingEarthTones: ['1618221195710-dd6b41faaea6', 'Living room in earth tones with a long sofa', 'neutral'],
  livingRoundTable: ['1622866306950-81d17097d458', 'Cozy living room with a round coffee table', 'neutral'],
  livingNeutral: ['1632829882891-5047ccc421bc', 'Neutral living room with a cream sofa', 'neutral'],
  livingOceanDining: ['1537726235470-8504e3beef77', 'Dining room with floor-to-ceiling ocean views', 'coast'],
  livingBoho: ['1499916078039-922301b0eb9b', 'Boho living room with plants and a woven throw', 'neutral'],
  livingGlass: ['1503174971373-b1f69850bded', 'Large living room with glass walls to a garden', 'warm'],
  livingGallery: ['1600210491369-e753d80a41f3', 'White living room with framed art', 'neutral'],
  livingGrey: ['1600121848594-d8644e57abab', 'Grey living room with a pendant lamp', 'neutral'],
  livingGreenOffice: ['1600494603989-9650cf6ddd3d', 'Green-walled room with a desk and armchair', 'neutral'],

  // Bedrooms
  bedWhite: ['1600607687644-c7171b42498f', 'White bedroom with large windows', 'warm'],
  bedGreyWalls: ['1560185893-a55cbc8c57e8', 'Bedroom with grey walls and a patterned rug', 'neutral'],
  bedTufted: ['1505693416388-ac5ce068fe85', 'Bedroom with a tufted headboard and bench', 'neutral'],
  bedOrange: ['1540518614846-7eded433c457', 'Bedroom with orange ottomans and a red painting', 'neutral'],
  bedGlassView: ['1578683010236-d716f9a3f461', 'Bedroom with floor-to-ceiling views', 'desert'],
  bedYellowPillow: ['1586105251261-72a756497a11', 'Black and white bedroom with a yellow pillow', 'neutral'],
  bedClassic: ['1590490360182-c33d57733427', 'Classic bedroom with a sofa at the foot of the bed', 'city'],
  bedBright: ['1595526114035-0d45ed16cfbf', 'Bright bedroom with white bedding', 'suburb'],
  bedWarmWood: ['1611892440504-42a792e24d32', 'Warm wood bedroom opening to a garden', 'tropical'],
  bedConcrete: ['1609766857041-ed402ea8069a', 'Loft bedroom with a concrete ceiling', 'city'],
  bedChannel: ['1616594039964-ae9021a400a0', 'Bedroom with a channel-tufted bed and chandelier', 'city'],
  bedDark: ['1617104678098-de229db51175', 'Dark-walled bedroom with a big window to the trees', 'forest'],
  bedHotel: ['1631049307264-da0ec9d70304', 'Crisp bedroom with a grey headboard', 'city'],
  bedCream: ['1559599238-308793637427', 'Cream bedroom with a gold mirror', 'neutral'],
  bedCozy: ['1562663474-6cbb3eaa4d14', 'Cozy corner with a knit throw and plants', 'neutral'],

  // Kitchens and baths
  kitchenMarble: ['1556911220-bff31c812dba', 'White kitchen with a marble counter', 'neutral'],
  kitchenWhite: ['1484154218962-a197022b5858', 'White kitchen with black pendant lights', 'neutral'],
  kitchenIsland: ['1507089947368-19c1da9775ae', 'Kitchen island with stools and glass pendants', 'neutral'],
  kitchenGreen: ['1600489000022-c2086d79f9d4', 'Green-cabinet kitchen with open shelves', 'neutral'],
  bathGlass: ['1584622650111-993a426fbf0a', 'Bathroom with a glass shower and wood vanity', 'neutral'],
  bathTub: ['1620626011761-996317b8d101', 'Freestanding tub by a tall window', 'neutral'],
  bathStone: ['1521783593447-5702b9bfd267', 'Stone-walled bathroom with a soaking tub', 'neutral'],
  bathDark: ['1600566752355-35792bedcfea', 'Dark bathroom with a soaking tub', 'neutral'],
} as const

const PHOTOS = {...BASE_PHOTOS, ...MORE_PHOTOS} as const

export type PhotoName = keyof typeof PHOTOS
export const PHOTO_NAMES = Object.keys(PHOTOS) as PhotoName[]

export const photo = (name: PhotoName) => ({
  url: unsplash(PHOTOS[name][0]),
  alt: PHOTOS[name][1],
  scene: PHOTOS[name][2] as Scene,
})

/** Scenes a stay type may show; a stay's own `scenes` replaces these (narrower or wider). */
const TYPE_SCENES: Record<SeedStay['propertyType'], Scene[]> = {
  cabin: ['forest', 'mountain', 'lake', 'countryside', 'neutral'],
  lodge: ['mountain', 'lake', 'forest', 'neutral'],
  beach: ['coast', 'tropical', 'warm', 'neutral'],
  villa: ['warm', 'desert', 'coast', 'tropical', 'countryside', 'neutral'],
  city: ['city', 'suburb', 'neutral'],
  apartment: ['city', 'suburb', 'neutral'],
  farm: ['countryside', 'forest', 'mountain', 'neutral'],
  unique: ['forest', 'mountain', 'lake', 'desert', 'coast', 'tropical', 'countryside', 'neutral'],
}

export const allowedScenes = (s: Pick<SeedStay, 'propertyType' | 'scenes'>): Scene[] =>
  s.scenes ?? TYPE_SCENES[s.propertyType]

const portrait = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=600&h=600&fit=crop&crop=faces&q=80`

export const cancellationPolicies = [
  {
    slug: 'flexible',
    name: 'Flexible',
    headline: 'Free cancellation',
    summary: 'Full refund up to 1 day before check-in.',
    fullRefundDaysBefore: 1,
    terms:
      'Cancel at least 24 hours before check-in (3:00 PM local time at the stay) for a full refund of the nightly rate, cleaning fee, and service fee.\n\nIf you cancel less than 24 hours before check-in, the first night and the service fee are not refunded. The remaining nights and the cleaning fee are refunded.\n\nIf you leave early after check-in, nights not yet stayed are refunded 24 hours after you cancel.',
  },
  {
    slug: 'moderate',
    name: 'Moderate',
    headline: 'Free cancellation',
    summary: 'Full refund up to 7 days before check-in.',
    fullRefundDaysBefore: 7,
    terms:
      'Cancel at least 7 days before check-in for a full refund of the nightly rate, cleaning fee, and service fee.\n\nIf you cancel less than 7 days before check-in, you get a 50% refund of the nightly rate for all nights. The cleaning fee is refunded in full. The service fee is not refunded.\n\nIf you leave early after check-in, nights not yet stayed are not refunded.',
  },
  {
    slug: 'strict',
    name: 'Strict',
    headline: 'Partial refund',
    summary: 'Full refund up to 14 days before check-in.',
    fullRefundDaysBefore: 14,
    terms:
      'Cancel at least 14 days before check-in for a full refund of the nightly rate, cleaning fee, and service fee.\n\nIf you cancel between 7 and 14 days before check-in, you get a 50% refund of the nightly rate. The cleaning fee is refunded in full. The service fee is not refunded.\n\nIf you cancel less than 7 days before check-in, the nightly rate and service fee are not refunded. The cleaning fee is refunded in full.',
  },
] as const

export type PolicySlug = (typeof cancellationPolicies)[number]['slug']

export const hosts = [
  {slug: 'alex-rivera', name: 'Alex', photo: '1507003211169-0a1dd7228f2d', isSuperhost: true, joinedYear: 2016, bio: 'Mountain cabins are my thing. I live twenty minutes from Lake Arrowhead and stock every place with good coffee, firewood, and trail maps.'},
  {slug: 'maya-chen', name: 'Maya', photo: '1494790108377-be9c29b29330', isSuperhost: true, joinedYear: 2018, bio: 'Interior designer turned host. I look after homes along the California coast and love recommending a quiet dinner spot.'},
  {slug: 'daniel-okafor', name: 'Daniel', photo: '1500648767791-00dcc994a43e', isSuperhost: false, joinedYear: 2021, bio: 'I grew up in Brooklyn and now host apartments in the neighborhoods I know best. Ask me about bakeries.'},
  {slug: 'claire-dubois', name: 'Claire', photo: '1438761681033-6461ffad8d80', isSuperhost: true, joinedYear: 2015, bio: 'Wine country local. My homes are close to the tasting rooms but far enough away to hear the crickets at night.'},
  {slug: 'walt-hendricks', name: 'Walt', photo: '1472099645785-5658abf4ff4e', isSuperhost: true, joinedYear: 2012, bio: 'Retired ski patroller. I keep cabins and lodges in the mountains of the West and the woods of northern New England, and I answer fast.'},
  {slug: 'sofia-marquez', name: 'Sofia', photo: '1544005313-94ddf0286df2', isSuperhost: false, joinedYear: 2020, bio: 'Desert lover hosting villas and unusual stays across the Southwest, from Palm Springs and Scottsdale to Sedona and Moab. Pools are always heated in winter.'},
  {slug: 'marco-bellini', name: 'Marco', photo: '1506794778202-cad84cf45f1d', isSuperhost: false, joinedYear: 2019, bio: 'Architect hosting a handful of modern villas. I care about light, quiet, and a kitchen you actually want to cook in.'},
  {slug: 'keiko-tanaka', name: 'Keiko', photo: '1534528741775-53994a69daeb', isSuperhost: true, joinedYear: 2017, bio: 'Island-born and beach-obsessed. I host homes in Hawaii, Florida, and up the Atlantic coast, and leave snorkel gear in every one.'},
  {slug: 'theo-park', name: 'Theo', photo: '1527980965255-d3b416303d12', isSuperhost: false, joinedYear: 2022, bio: 'City host in Seattle, Chicago, New York, and a few other big cities. Fast Wi-Fi and a real desk are non-negotiable for me too.'},
  {slug: 'amara-johnson', name: 'Amara', photo: '1531123897727-8f129e1688ce', isSuperhost: true, joinedYear: 2014, bio: 'Southern hospitality from the Smokies to the Gulf and Texas Hill Country. Porch swings, local honey, and dogs welcome wherever I can.'},
] as const

export type HostSlug = (typeof hosts)[number]['slug']

export const hostPhoto = (id: string) => portrait(id)

export const policies = [
  {
    slug: 'booking-and-check-in',
    title: 'Booking and check-in',
    topic: 'booking',
    body:
      'Your booking is confirmed when you receive a confirmation email from Roam. Check-in and check-out times are set by each stay and shown on its page.\n\nCheck-in instructions, including door codes and parking details, are sent 48 hours before check-in. If you have not received them 24 hours before check-in, contact Roam support.\n\nThe number of guests may not exceed the maximum shown on the stay page. Guests under 18 must be accompanied by an adult on the booking.',
  },
  {
    slug: 'payments-and-fees',
    title: 'Payments and fees',
    topic: 'payments',
    body:
      'You pay the full amount when you book. The total includes the nightly rate for each night, the stay\'s cleaning fee, and Roam\'s service fee, which is a percentage of the nightly subtotal.\n\nPrices are shown in US dollars. Any applicable local taxes are shown at checkout before you pay.\n\nRefunds go back to the original payment method within 5 to 10 business days.',
  },
  {
    slug: 'cancellations',
    title: 'Cancellations',
    topic: 'cancellation',
    body:
      'Each stay has a cancellation policy, Flexible, Moderate, or Strict, shown on the stay page before you book. Your refund depends on that policy and on when you cancel.\n\nIf a host cancels your booking, you receive a full refund, including all fees.\n\nIf a stay is not as described or is unsafe, contact Roam support within 24 hours of check-in to request a rebooking or refund.',
  },
  {
    slug: 'pets',
    title: 'Pets',
    topic: 'pets',
    body:
      'Pets are allowed only at stays marked Pet Friendly. Up to two dogs or cats are allowed unless the stay\'s house rules say otherwise.\n\nPets must not be left alone in the stay unless crated, and must not be on beds or furniture where the house rules forbid it.\n\nAssistance animals are always welcome and are not counted as pets.',
  },
  {
    slug: 'safety',
    title: 'Safety',
    topic: 'safety',
    body:
      'Every stay must have a working smoke detector, a carbon monoxide detector where fuel-burning appliances are present, and a fire extinguisher.\n\nHot tubs and pools are used at your own risk. Children must be supervised around water at all times.\n\nIn an emergency, call 911 first, then contact Roam support.',
  },
  {
    slug: 'support',
    title: 'Contacting support',
    topic: 'support',
    body:
      'Roam support is available 24 hours a day, every day, from the Profile tab in the app.\n\nFor questions about a specific stay, message the host first. Hosts aim to reply within one hour.\n\nIf a question isn\'t answered by the stay\'s details or Roam\'s policies, contact support and we will help.',
  },
] as const

export const bookingSettings = {serviceFeePercent: 12}

export type Rules = {
  checkInTime: string
  checkOutTime: string
  quietHoursStart?: string
  quietHoursEnd?: string
  smokingAllowed: boolean
  partiesAllowed: boolean
  additionalRules: string[]
}

export const rules = (r: Partial<Rules> = {}): Rules => ({
  checkInTime: '15:00',
  checkOutTime: '11:00',
  quietHoursStart: '22:00',
  quietHoursEnd: '08:00',
  smokingAllowed: false,
  partiesAllowed: false,
  additionalRules: [],
  ...r,
})

export type SeedStay = {
  slug: string
  title: string
  propertyType: 'cabin' | 'beach' | 'city' | 'villa' | 'apartment' | 'unique' | 'farm' | 'lodge'
  city: string
  state: string
  pricePerNight: number
  cleaningFee: number
  maxGuests: number
  bedrooms: number
  beds: number
  bathrooms: number
  petsAllowed: boolean
  amenities: string[]
  highlights: string[]
  rating: number
  reviewCount: number
  description: string
  surroundings: string
  vibe: string[]
  photos: PhotoName[]
  /** Overrides the type's allowed photo scenes, e.g. a desert cabin. */
  scenes?: Scene[]
  host: HostSlug
  cancellationPolicy: PolicySlug
  houseRules: Rules
}

export const stays: SeedStay[] = [
  // The 18 stays from src/data/properties.ts (same slugs and copy).
  {
    slug: 'modern-cabin-lake-arrowhead',
    title: 'Modern Cabin with Hot Tub',
    propertyType: 'cabin', city: 'Lake Arrowhead', state: 'CA',
    pricePerNight: 289, cleaningFee: 0, maxGuests: 6, bedrooms: 3, beds: 3, bathrooms: 2,
    petsAllowed: true,
    amenities: ['hotTub', 'fireplace', 'firePit', 'wifi', 'kitchen', 'parking', 'forestView'],
    highlights: ['hotTub', 'pets', 'wifi', 'forestView'],
    rating: 4.9, reviewCount: 342,
    description: 'A glass-fronted cabin tucked into tall pines, five minutes from the lake. Soak in the cedar hot tub, then gather around the fire pit under the stars.',
    surroundings: 'Set on a quiet cul-de-sac surrounded by Jeffrey pines. The village shops and the lake are a five-minute drive, and hiking trails start at the end of the street.',
    vibe: ['quiet', 'cozy', 'secluded', 'forest', 'romantic'],
    photos: ['modernCabin', 'livingWoodWall', 'bedDark', 'kitchenWhite', 'bathTub'],
    host: 'alex-rivera', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['Up to two dogs are welcome. Please keep them off the beds.', 'The hot tub closes at 10:00 PM.']}),
  },
  {
    slug: 'oceanview-villa-malibu',
    title: 'Oceanview Villa with Private Pool',
    propertyType: 'villa', city: 'Malibu', state: 'CA',
    pricePerNight: 412, cleaningFee: 175, maxGuests: 8, bedrooms: 4, beds: 5, bathrooms: 3.5,
    petsAllowed: false,
    amenities: ['pool', 'oceanView', 'wifi', 'kitchen', 'ac', 'parking', 'workspace'],
    highlights: ['pool', 'oceanView', 'wifi', 'workspace'],
    rating: 4.8, reviewCount: 128,
    description: "A white modern villa on the bluffs above the Pacific with an infinity pool facing the sunset. Floor-to-ceiling glass and a chef's kitchen make it easy to stay in.",
    surroundings: 'On a private bluff road above Point Dume. Zuma Beach is a three-minute drive, and the nearest neighbor is behind a tall hedge.',
    vibe: ['luxury', 'sunny', 'modern', 'romantic', 'views'],
    photos: ['malibuVilla', 'livingOceanDining', 'bedGlassView', 'kitchenMarble', 'bathGlass'],
    host: 'maya-chen', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', additionalRules: ['No events or filming without written permission.']}),
  },
  {
    slug: 'a-frame-monte-rio',
    title: 'A-Frame in the Redwoods',
    propertyType: 'cabin', city: 'Monte Rio', state: 'CA',
    pricePerNight: 236, cleaningFee: 85, maxGuests: 4, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: true,
    amenities: ['fireplace', 'wifi', 'kitchen', 'parking', 'forestView'],
    highlights: ['fireplace', 'pets', 'forestView', 'wifi'],
    rating: 4.9, reviewCount: 96,
    description: 'A classic A-frame under old-growth redwoods along the Russian River. A wood stove, a reading loft, and nothing but birdsong in the morning.',
    surroundings: 'A short walk to a river beach for swimming and kayaking. Guerneville\'s cafés are ten minutes away, and the Pacific is twenty.',
    vibe: ['quiet', 'cozy', 'secluded', 'forest', 'rustic'],
    photos: ['aFrame', 'livingBoho', 'bedCozy', 'kitchenGreen', 'bathStone'],
    host: 'alex-rivera', cancellationPolicy: 'flexible',
    houseRules: rules({additionalRules: ['The wood stove must be fully out before you leave.', 'Dogs are welcome; please bring their own bedding.']}),
  },
  {
    slug: 'designer-home-healdsburg',
    title: 'Designer Home in Wine Country',
    propertyType: 'villa', city: 'Healdsburg', state: 'CA',
    pricePerNight: 348, cleaningFee: 150, maxGuests: 8, bedrooms: 4, beds: 4, bathrooms: 3,
    petsAllowed: false,
    amenities: ['pool', 'wifi', 'kitchen', 'ac', 'workspace', 'parking'],
    highlights: ['pool', 'workspace', 'kitchen', 'ac'],
    rating: 4.7, reviewCount: 201,
    description: "An architect-designed home a short bike ride from Healdsburg's tasting rooms. Open-plan living spills onto a lawn shaded by a century-old oak.",
    surroundings: 'Surrounded by vineyards on a country lane. The plaza, restaurants, and dozens of tasting rooms are a ten-minute bike ride.',
    vibe: ['modern', 'stylish', 'wine', 'family', 'sunny'],
    photos: ['healdsburgHome', 'gardenPool', 'livingTealOpen', 'bedWhite', 'kitchenIsland'],
    host: 'claire-dubois', cancellationPolicy: 'moderate',
    houseRules: rules({quietHoursStart: '21:00', additionalRules: ['Bikes in the garage are free to use. Please lock them in town.']}),
  },
  {
    slug: 'lakeside-cabin-tahoe',
    title: 'Lakeside Cabin on Tahoe',
    propertyType: 'cabin', city: 'South Lake Tahoe', state: 'CA',
    pricePerNight: 318, cleaningFee: 120, maxGuests: 6, bedrooms: 2, beds: 3, bathrooms: 2,
    petsAllowed: false,
    amenities: ['hotTub', 'fireplace', 'wifi', 'kitchen', 'parking', 'lakeView', 'mountainView'],
    highlights: ['hotTub', 'fireplace', 'lakeView', 'mountainView'],
    rating: 4.8, reviewCount: 187,
    description: 'A cabin on stilts right over the water, with the Sierra rising behind it. Kayaks are included, and the hot tub faces the lake.',
    surroundings: 'Right on the water with a private dock. Heavenly ski area is fifteen minutes away, and the casinos and restaurants of Stateline are ten.',
    vibe: ['views', 'lake', 'cozy', 'family', 'mountain'],
    photos: ['tahoeCabin', 'mountainLake', 'livingStairs', 'bedTufted', 'kitchenWhite'],
    host: 'walt-hendricks', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', checkOutTime: '10:00', additionalRules: ['Life jackets must be worn on the kayaks.']}),
  },
  {
    slug: 'pine-cabin-idyllwild',
    title: 'Rustic Pine Cabin',
    propertyType: 'cabin', city: 'Idyllwild', state: 'CA',
    pricePerNight: 145, cleaningFee: 60, maxGuests: 4, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: true,
    amenities: ['fireplace', 'firePit', 'kitchen', 'parking', 'forestView'],
    highlights: ['fireplace', 'pets', 'firePit', 'forestView'],
    rating: 4.6, reviewCount: 410,
    description: 'A small log cabin on a wooded acre at the end of a dirt road. No Wi-Fi on purpose: bring books, boots, and the dog.',
    surroundings: 'At the end of a dirt road, a mile above town. The Devil\'s Slide trail to Tahquitz Peak is a ten-minute drive.',
    vibe: ['quiet', 'rustic', 'secluded', 'forest', 'budget'],
    photos: ['pineCabin', 'cliffCabin', 'livingMinimal', 'bedCozy', 'bathStone'],
    host: 'alex-rivera', cancellationPolicy: 'flexible',
    houseRules: rules({additionalRules: ['Fire pit use depends on the daily fire danger level posted at the door.', 'There is no Wi-Fi and cell signal is weak.']}),
  },
  {
    slug: 'beach-house-laguna',
    title: 'Laguna Beach House with Pool',
    propertyType: 'beach', city: 'Laguna Beach', state: 'CA',
    pricePerNight: 465, cleaningFee: 200, maxGuests: 10, bedrooms: 5, beds: 6, bathrooms: 4,
    petsAllowed: true,
    amenities: ['pool', 'oceanView', 'beachAccess', 'wifi', 'kitchen', 'ac', 'parking'],
    highlights: ['pool', 'beachAccess', 'oceanView', 'pets'],
    rating: 4.8, reviewCount: 154,
    description: 'A breezy two-story house with wraparound porches, a pool, and a path down to a quiet cove. Room for the whole family and their boards.',
    surroundings: 'A private path leads down to Victoria Beach. Downtown Laguna, galleries, and the boardwalk are a five-minute drive.',
    vibe: ['sunny', 'family', 'lively', 'coastal'],
    photos: ['lagunaHouse', 'coveCoast', 'livingIndoorOutdoor', 'bedWhite', 'kitchenMarble'],
    host: 'maya-chen', cancellationPolicy: 'strict',
    houseRules: rules({additionalRules: ['Rinse sand off at the outdoor shower before coming inside.', 'Pool gate must stay closed.']}),
  },
  {
    slug: 'carmel-retreat',
    title: 'Poolside Retreat in Carmel',
    propertyType: 'beach', city: 'Carmel-by-the-Sea', state: 'CA',
    pricePerNight: 520, cleaningFee: 180, maxGuests: 6, bedrooms: 3, beds: 3, bathrooms: 2.5,
    petsAllowed: false,
    amenities: ['pool', 'hotTub', 'oceanView', 'wifi', 'kitchen'],
    highlights: ['pool', 'hotTub', 'oceanView', 'wifi'],
    rating: 4.9, reviewCount: 73,
    description: 'A low, glassy retreat built around a dark-tiled pool, a short walk from Carmel Beach. Quiet evenings and fog rolling in off the bay.',
    surroundings: 'Four blocks from Carmel Beach and Ocean Avenue. Point Lobos and the start of Big Sur are a fifteen-minute drive south.',
    vibe: ['luxury', 'quiet', 'romantic', 'coastal'],
    photos: ['carmelRetreat', 'beachSunset', 'livingGlass', 'bedCream', 'bathTub'],
    host: 'maya-chen', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', quietHoursStart: '21:00', additionalRules: ['The pool is heated from April to October.']}),
  },
  {
    slug: 'palm-springs-villa',
    title: 'Midcentury Villa in Palm Springs',
    propertyType: 'villa', city: 'Palm Springs', state: 'CA',
    pricePerNight: 395, cleaningFee: 160, maxGuests: 8, bedrooms: 4, beds: 4, bathrooms: 3,
    petsAllowed: true,
    amenities: ['pool', 'hotTub', 'ac', 'wifi', 'kitchen', 'parking', 'mountainView'],
    highlights: ['pool', 'pets', 'hotTub', 'mountainView'],
    rating: 4.7, reviewCount: 239,
    description: 'Clean lines, a striped pool, and mountain views from every room. Walk to Palm Canyon Drive for dinner, then swim under the desert stars.',
    surroundings: 'In the Movie Colony neighborhood, a ten-minute walk to Palm Canyon Drive. The aerial tramway is a five-minute drive.',
    vibe: ['sunny', 'lively', 'stylish', 'desert'],
    photos: ['palmSpringsVilla', 'palmVillaDusk', 'livingYellowChair', 'bedYellowPillow', 'bathGlass'],
    host: 'sofia-marquez', cancellationPolicy: 'moderate',
    houseRules: rules({checkInTime: '16:00', partiesAllowed: false, additionalRules: ['City rules require outdoor noise to stop at 10:00 PM.', 'Dogs are welcome; pool towels are not for pets.']}),
  },
  {
    slug: 'silver-lake-loft',
    title: 'Sunny Loft in Silver Lake',
    propertyType: 'city', city: 'Los Angeles', state: 'CA',
    pricePerNight: 165, cleaningFee: 55, maxGuests: 2, bedrooms: 0, beds: 1, bathrooms: 1,
    petsAllowed: true,
    amenities: ['wifi', 'workspace', 'kitchen', 'ac'],
    highlights: ['workspace', 'pets', 'wifi', 'ac'],
    rating: 4.6, reviewCount: 318,
    description: 'A plant-filled loft above a coffee shop in Silver Lake, with a real desk and fast Wi-Fi. The reservoir loop is two blocks away.',
    surroundings: 'On Sunset Junction, with coffee, record shops, and restaurants on the block. Street noise winds down by 11 PM.',
    vibe: ['lively', 'stylish', 'walkable', 'plants'],
    photos: ['silverLakeLoft', 'livingBlueSofa', 'bedBright', 'kitchenGreen', 'bathGlass'],
    host: 'theo-park', cancellationPolicy: 'flexible',
    houseRules: rules({checkInTime: '14:00', additionalRules: ['Please water the plants if you stay more than three nights.']}),
  },
  {
    slug: 'hearth-loft-sf',
    title: 'Fireplace Loft in Hayes Valley',
    propertyType: 'city', city: 'San Francisco', state: 'CA',
    pricePerNight: 240, cleaningFee: 90, maxGuests: 3, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: false,
    amenities: ['fireplace', 'wifi', 'workspace', 'kitchen'],
    highlights: ['fireplace', 'workspace', 'wifi', 'kitchen'],
    rating: 4.7, reviewCount: 142,
    description: 'A skylit loft with a gas fireplace on a calm street in Hayes Valley. Cafés, galleries, and the symphony are all within a few blocks.',
    surroundings: 'On a residential side street off Hayes Street. Patricia\'s Green, the symphony, and Muni lines are all within a few minutes on foot.',
    vibe: ['cozy', 'walkable', 'stylish', 'quiet'],
    photos: ['hayesLoft', 'cityTownhouse', 'livingGallery', 'bedHotel', 'kitchenWhite'],
    host: 'theo-park', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['Street parking only; permits are not provided.']}),
  },
  {
    slug: 'snowy-lodge-breckenridge',
    title: 'Snowy Lodge by the Pond',
    propertyType: 'cabin', city: 'Breckenridge', state: 'CO',
    pricePerNight: 375, cleaningFee: 175, maxGuests: 8, bedrooms: 4, beds: 5, bathrooms: 3,
    petsAllowed: true,
    amenities: ['hotTub', 'fireplace', 'wifi', 'kitchen', 'parking', 'mountainView'],
    highlights: ['hotTub', 'pets', 'fireplace', 'mountainView'],
    rating: 4.9, reviewCount: 205,
    description: 'A timber lodge glowing beside a frozen pond, ten minutes from the lifts. Ski all day, then thaw out in the hot tub with the dog asleep by the fire.',
    surroundings: 'Ten minutes to the Breckenridge gondola by free shuttle, which stops at the end of the driveway. Main Street is a short drive.',
    vibe: ['cozy', 'mountain', 'family', 'snow'],
    photos: ['breckLodge', 'alpineCabin', 'livingBeams', 'bedDark', 'bathStone'],
    host: 'walt-hendricks', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', checkOutTime: '10:00', additionalRules: ['A four-wheel-drive vehicle or chains are needed from November to April.', 'Ski boots stay in the mudroom.']}),
  },
  {
    slug: 'mount-hood-cabin',
    title: 'Sunset Cabin near Mount Hood',
    propertyType: 'cabin', city: 'Government Camp', state: 'OR',
    pricePerNight: 198, cleaningFee: 85, maxGuests: 5, bedrooms: 2, beds: 3, bathrooms: 1.5,
    petsAllowed: false,
    amenities: ['fireplace', 'firePit', 'wifi', 'kitchen', 'parking', 'mountainView', 'forestView'],
    highlights: ['fireplace', 'firePit', 'mountainView', 'forestView'],
    rating: 4.8, reviewCount: 167,
    description: 'A dark-sided cabin on a ridge with long views west to the sunset. Trailheads start at the door, and the fire pit is ready for evening.',
    surroundings: 'On a forested ridge above Government Camp. Timberline Lodge is fifteen minutes up the mountain, and Mirror Lake trail starts nearby.',
    vibe: ['quiet', 'secluded', 'mountain', 'views'],
    photos: ['hoodCabin', 'mountainDeck', 'livingEarthTones', 'bedDark', 'kitchenGreen'],
    host: 'walt-hendricks', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['A Sno-Park permit is required to park on the road in winter.']}),
  },
  {
    slug: 'islamorada-bungalow',
    title: 'Overwater Bungalow in the Keys',
    propertyType: 'beach', city: 'Islamorada', state: 'FL',
    pricePerNight: 430, cleaningFee: 150, maxGuests: 4, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: false,
    amenities: ['oceanView', 'beachAccess', 'wifi', 'ac', 'kitchen'],
    highlights: ['oceanView', 'beachAccess', 'ac', 'wifi'],
    rating: 4.8, reviewCount: 98,
    description: 'A thatched bungalow on a private dock over turquoise water. Snorkel off the steps, then watch the sun drop into the Gulf.',
    surroundings: 'On the bay side of Upper Matecumbe Key. Fishing charters, Robbie\'s tarpon feeding, and seafood shacks are a few minutes\' drive.',
    vibe: ['romantic', 'tropical', 'quiet', 'sunny'],
    photos: ['keysBungalow', 'clearWater', 'livingNeutral', 'bedCream', 'bathTub'],
    host: 'keiko-tanaka', cancellationPolicy: 'strict',
    houseRules: rules({additionalRules: ['Children under 12 must wear a life jacket on the dock.', 'Reef-safe sunscreen only, please.']}),
  },
  {
    slug: 'brooklyn-apartment',
    title: 'Bright Apartment in Brooklyn',
    propertyType: 'city', city: 'Brooklyn', state: 'NY',
    pricePerNight: 185, cleaningFee: 75, maxGuests: 3, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: false,
    amenities: ['wifi', 'workspace', 'kitchen', 'ac'],
    highlights: ['workspace', 'wifi', 'kitchen', 'ac'],
    rating: 4.5, reviewCount: 276,
    description: 'A sunny brownstone apartment in Fort Greene, near the park and the subway. Big windows, a dining table for six, and good coffee downstairs.',
    surroundings: 'Two blocks from Fort Greene Park and the C train. The Saturday farmers market and BAM are within a ten-minute walk.',
    vibe: ['lively', 'walkable', 'stylish'],
    photos: ['brooklynApt', 'brooklynSkyline', 'livingDining', 'bedGreyWalls', 'kitchenWhite'],
    host: 'daniel-okafor', cancellationPolicy: 'moderate',
    houseRules: rules({checkInTime: '16:00', additionalRules: ['Third-floor walk-up with no elevator.']}),
  },
  {
    slug: 'austin-flat',
    title: 'Calm Flat on South Congress',
    propertyType: 'city', city: 'Austin', state: 'TX',
    pricePerNight: 95, cleaningFee: 40, maxGuests: 2, bedrooms: 1, beds: 1, bathrooms: 1,
    petsAllowed: true,
    amenities: ['wifi', 'ac', 'kitchen', 'parking'],
    highlights: ['pets', 'ac', 'wifi', 'parking'],
    rating: 4.6, reviewCount: 389,
    description: 'A calm, airy flat a block off South Congress, set back from the noise. Live music and tacos are a five-minute walk away.',
    surroundings: 'A block east of South Congress Avenue, behind a quiet courtyard. Lady Bird Lake and the bat bridge are a fifteen-minute walk.',
    vibe: ['quiet', 'budget', 'walkable', 'cozy'],
    photos: ['austinFlat', 'porch', 'livingRoundTable', 'bedCream', 'bathGlass'],
    host: 'amara-johnson', cancellationPolicy: 'flexible',
    houseRules: rules({additionalRules: ['One dog under 40 lb is welcome.']}),
  },
  {
    slug: 'scottsdale-villa',
    title: 'Desert Villa with Infinity Pool',
    propertyType: 'villa', city: 'Scottsdale', state: 'AZ',
    pricePerNight: 620, cleaningFee: 250, maxGuests: 10, bedrooms: 5, beds: 6, bathrooms: 4.5,
    petsAllowed: false,
    amenities: ['pool', 'hotTub', 'ac', 'wifi', 'kitchen', 'workspace', 'parking', 'mountainView'],
    highlights: ['pool', 'hotTub', 'mountainView', 'workspace'],
    rating: 5.0, reviewCount: 64,
    description: 'A sculptural villa with an infinity pool facing the McDowell Mountains. Big enough for a family reunion, quiet enough for a long weekend.',
    surroundings: 'On two acres of desert in north Scottsdale. Golf courses and the Sonoran Preserve trailheads are minutes away, and Old Town is a twenty-minute drive.',
    vibe: ['luxury', 'modern', 'family', 'desert', 'views'],
    photos: ['scottsdaleVilla', 'redRocks', 'livingIndoorOutdoor', 'bedGlassView', 'bathDark'],
    host: 'sofia-marquez', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', additionalRules: ['Pool heating is available for an extra charge from November to March.']}),
  },
  {
    slug: 'montecito-villa',
    title: 'Garden Villa in Montecito',
    propertyType: 'villa', city: 'Montecito', state: 'CA',
    pricePerNight: 540, cleaningFee: 220, maxGuests: 6, bedrooms: 3, beds: 3, bathrooms: 3,
    petsAllowed: true,
    amenities: ['pool', 'oceanView', 'wifi', 'kitchen', 'ac', 'parking'],
    highlights: ['pool', 'pets', 'oceanView', 'ac'],
    rating: 4.9, reviewCount: 88,
    description: 'A white villa hidden behind palms and bougainvillea, with a lap pool and glimpses of the ocean. Total privacy, ten minutes from Butterfly Beach.',
    surroundings: 'Behind a gated drive in the Montecito foothills. Coast Village Road\'s cafés are five minutes away, and Butterfly Beach is ten.',
    vibe: ['quiet', 'luxury', 'secluded', 'garden', 'romantic'],
    photos: ['montecitoVilla', 'gardenPool', 'livingCoffered', 'bedTufted', 'bathTub'],
    host: 'claire-dubois', cancellationPolicy: 'strict',
    houseRules: rules({quietHoursStart: '21:00', additionalRules: ['Dogs are welcome in the garden; please keep them out of the pool.']}),
  },

  // 12 new stays.
  {
    slug: 'boathouse-cabin-lake-chelan',
    title: 'Boathouse Cabin on Lake Chelan',
    propertyType: 'cabin', city: 'Chelan', state: 'WA',
    pricePerNight: 265, cleaningFee: 95, maxGuests: 4, bedrooms: 2, beds: 2, bathrooms: 1,
    petsAllowed: false,
    amenities: ['fireplace', 'wifi', 'kitchen', 'parking', 'lakeView', 'mountainView'],
    highlights: ['lakeView', 'mountainView', 'fireplace', 'wifi'],
    rating: 4.8, reviewCount: 112,
    description: 'A converted wooden boathouse standing over the glassy north end of Lake Chelan. Wake up to mountains reflected in the water and swim straight off the deck.',
    surroundings: 'At the quiet north shore, twenty minutes up-lake from town. Wineries line the south shore, and Stehekin ferries leave from Fields Point nearby.',
    vibe: ['quiet', 'lake', 'romantic', 'views', 'secluded'],
    photos: ['chelanBoathouse', 'mountainLake', 'livingEarthTones', 'bedDark', 'bathStone'],
    host: 'walt-hendricks', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['No diving from the deck; the water is shallow near the pilings.']}),
  },
  {
    slug: 'hilltop-log-home-gatlinburg',
    title: 'Hilltop Log Home in the Smokies',
    propertyType: 'cabin', city: 'Gatlinburg', state: 'TN',
    pricePerNight: 225, cleaningFee: 125, maxGuests: 10, bedrooms: 4, beds: 6, bathrooms: 3,
    petsAllowed: true,
    amenities: ['hotTub', 'fireplace', 'firePit', 'wifi', 'kitchen', 'parking', 'mountainView'],
    highlights: ['hotTub', 'pets', 'mountainView', 'firePit'],
    rating: 4.7, reviewCount: 356,
    description: 'A big log home on a hilltop with layered views of the Smoky Mountains. Long porches, a hot tub, and a game room make it a favorite for family reunions.',
    surroundings: 'Fifteen minutes from downtown Gatlinburg and the entrance to Great Smoky Mountains National Park. The last mile is a steep paved road.',
    vibe: ['family', 'cozy', 'mountain', 'views', 'rustic'],
    photos: ['smokiesLogHome', 'cliffCabin', 'livingBeams', 'bedTufted', 'kitchenIsland'],
    host: 'amara-johnson', cancellationPolicy: 'moderate',
    houseRules: rules({checkInTime: '16:00', checkOutTime: '10:00', additionalRules: ['Up to two dogs; a pet fee is not charged.', 'Bears are active here. Lock the trash bin every night.']}),
  },
  {
    slug: 'storybook-cottage-asheville',
    title: 'Storybook Cottage in Asheville',
    propertyType: 'cabin', city: 'Asheville', state: 'NC',
    pricePerNight: 158, cleaningFee: 65, maxGuests: 3, bedrooms: 1, beds: 2, bathrooms: 1,
    petsAllowed: true,
    amenities: ['fireplace', 'wifi', 'kitchen', 'parking', 'workspace', 'forestView'],
    highlights: ['fireplace', 'pets', 'forestView', 'workspace'],
    rating: 4.9, reviewCount: 221,
    description: 'A white clapboard cottage with a red door, a picket fence, and maples that turn gold in October. Light the fireplace, read on the window seat, and walk to breakfast.',
    surroundings: 'In the leafy Montford historic district, a fifteen-minute walk to downtown breweries and galleries. The Blue Ridge Parkway is a ten-minute drive.',
    vibe: ['cozy', 'quiet', 'charming', 'walkable', 'autumn'],
    photos: ['ashevilleCottage', 'livingBoho', 'bedCozy', 'kitchenGreen', 'bathGlass'],
    host: 'amara-johnson', cancellationPolicy: 'flexible',
    houseRules: rules({additionalRules: ['One dog is welcome; the yard is fully fenced.']}),
  },
  {
    slug: 'beach-lodge-kihei',
    title: 'Poolside Beach Lodge in Maui',
    propertyType: 'beach', city: 'Kihei', state: 'HI',
    pricePerNight: 495, cleaningFee: 210, maxGuests: 8, bedrooms: 3, beds: 4, bathrooms: 3,
    petsAllowed: false,
    amenities: ['pool', 'oceanView', 'beachAccess', 'wifi', 'kitchen', 'ac', 'parking'],
    highlights: ['pool', 'beachAccess', 'oceanView', 'ac'],
    rating: 4.9, reviewCount: 143,
    description: 'A timber lodge with a curved pool and loungers just steps from the sand. Watch humpback whales from the lanai in winter and snorkel with turtles in summer.',
    surroundings: 'Across a lawn from Kamaole Beach III. Shops and shave ice are a short walk, and the road to Haleakala starts twenty minutes away.',
    vibe: ['tropical', 'sunny', 'family', 'relaxing'],
    photos: ['kiheiLodge', 'tropicalPool', 'livingOceanDining', 'bedWarmWood', 'bathTub'],
    host: 'keiko-tanaka', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', checkOutTime: '10:00', additionalRules: ['Reef-safe sunscreen only, please.', 'Beach chairs and snorkel gear are in the garage.']}),
  },
  {
    slug: 'gulf-cottage-sanibel',
    title: 'Gulf Beach Cottage on Sanibel',
    propertyType: 'beach', city: 'Sanibel', state: 'FL',
    pricePerNight: 275, cleaningFee: 110, maxGuests: 6, bedrooms: 3, beds: 3, bathrooms: 2,
    petsAllowed: true,
    amenities: ['beachAccess', 'oceanView', 'wifi', 'kitchen', 'ac', 'parking'],
    highlights: ['beachAccess', 'pets', 'oceanView', 'ac'],
    rating: 4.7, reviewCount: 187,
    description: 'A raised cottage under swaying palms with a screened porch facing the Gulf. Bikes, beach chairs, and shelling buckets are waiting by the door.',
    surroundings: 'A two-minute walk to a quiet stretch of Gulf beach famous for shelling. The bike path runs past the driveway, and Ding Darling refuge is five minutes away.',
    vibe: ['relaxing', 'family', 'coastal', 'quiet', 'sunny'],
    photos: ['sanibelCottage', 'palmBeach', 'livingNeutral', 'bedCream', 'kitchenMarble'],
    host: 'keiko-tanaka', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['Dogs are welcome on the property; check beach signs for leash rules.', 'Turn off outdoor lights at night during turtle nesting season, May to October.']}),
  },
  {
    slug: 'blue-cottage-cannon-beach',
    title: 'Blue Cottage near Haystack Rock',
    propertyType: 'beach', city: 'Cannon Beach', state: 'OR',
    pricePerNight: 215, cleaningFee: 90, maxGuests: 4, bedrooms: 2, beds: 2, bathrooms: 1,
    petsAllowed: true,
    amenities: ['fireplace', 'beachAccess', 'wifi', 'kitchen', 'parking'],
    highlights: ['beachAccess', 'pets', 'fireplace', 'wifi'],
    rating: 4.8, reviewCount: 164,
    description: 'A blue shingled cottage behind a white picket fence, three blocks from the beach. Walk the tide pools at Haystack Rock, then warm up by the fireplace.',
    surroundings: 'Three blocks from the beach and a five-minute walk to Haystack Rock. Bakeries and galleries on Hemlock Street are a short stroll.',
    vibe: ['cozy', 'coastal', 'walkable', 'charming'],
    photos: ['cannonCottage', 'coveCoast', 'livingBlueSofa', 'bedGreyWalls', 'kitchenWhite'],
    scenes: ['coast', 'suburb', 'neutral'],
    host: 'walt-hendricks', cancellationPolicy: 'flexible',
    houseRules: rules({additionalRules: ['Dogs are welcome; there is a dog shower in the side yard.']}),
  },
  {
    slug: 'spanish-villa-ojai',
    title: 'Spanish Villa in Ojai',
    propertyType: 'villa', city: 'Ojai', state: 'CA',
    pricePerNight: 465, cleaningFee: 200, maxGuests: 8, bedrooms: 4, beds: 4, bathrooms: 3.5,
    petsAllowed: false,
    amenities: ['pool', 'hotTub', 'fireplace', 'wifi', 'kitchen', 'ac', 'parking', 'mountainView'],
    highlights: ['pool', 'hotTub', 'mountainView', 'fireplace'],
    rating: 4.9, reviewCount: 77,
    description: 'A Spanish Colonial villa with arched loggias wrapped around a lantern-lit pool. Evenings are for the famous pink moment over the Topatopa Mountains.',
    surroundings: 'On an olive and citrus ranch at the edge of the Ojai Valley. Downtown\'s arcade, bookstores, and farm-to-table restaurants are a ten-minute drive.',
    vibe: ['luxury', 'romantic', 'quiet', 'views', 'garden'],
    photos: ['ojaiVilla', 'cabanaPool', 'livingBeams', 'bedWhite', 'bathStone'],
    host: 'claire-dubois', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', quietHoursStart: '21:00', additionalRules: ['No events or amplified music.']}),
  },
  {
    slug: 'modern-villa-lake-austin',
    title: 'Modern Villa above Lake Austin',
    propertyType: 'villa', city: 'Austin', state: 'TX',
    pricePerNight: 585, cleaningFee: 240, maxGuests: 12, bedrooms: 5, beds: 7, bathrooms: 5,
    petsAllowed: false,
    amenities: ['pool', 'hotTub', 'wifi', 'kitchen', 'ac', 'workspace', 'parking', 'lakeView'],
    highlights: ['pool', 'lakeView', 'hotTub', 'workspace'],
    rating: 4.8, reviewCount: 59,
    description: 'A white modern villa above Lake Austin with a resort-size pool, an outdoor kitchen, and a boat dock below. Room for twelve and a dining table that seats them all.',
    surroundings: 'In the hills west of downtown, twenty minutes from South Congress. The private dock has a swim ladder and space for rented boats.',
    vibe: ['luxury', 'lively', 'family', 'modern', 'views'],
    photos: ['lakeAustinVilla', 'resortPool', 'livingWoodWall', 'bedWhite', 'kitchenIsland'],
    host: 'marco-bellini', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', partiesAllowed: false, additionalRules: ['Gatherings over 12 people need written approval.']}),
  },
  {
    slug: 'glass-pool-house-rancho-mirage',
    title: 'Glass Pool House in Rancho Mirage',
    propertyType: 'villa', city: 'Rancho Mirage', state: 'CA',
    pricePerNight: 435, cleaningFee: 180, maxGuests: 6, bedrooms: 3, beds: 3, bathrooms: 3,
    petsAllowed: true,
    amenities: ['pool', 'hotTub', 'ac', 'wifi', 'kitchen', 'parking', 'workspace'],
    highlights: ['pool', 'pets', 'hotTub', 'workspace'],
    rating: 4.6, reviewCount: 94,
    description: 'Walls of glass slide open so the living room and pool become one space. A quiet, sunlit house built for long swims and longer naps.',
    surroundings: 'In a gated golf community with views to Mount San Jacinto. El Paseo shopping is ten minutes away, and Palm Springs is twenty.',
    vibe: ['modern', 'quiet', 'sunny', 'desert', 'stylish'],
    photos: ['ranchoMirageHouse', 'poolDeck', 'livingGlass', 'bedGlassView', 'bathDark'],
    host: 'sofia-marquez', cancellationPolicy: 'moderate',
    houseRules: rules({checkInTime: '16:00', additionalRules: ['One dog under 50 lb is welcome.']}),
  },
  {
    slug: 'design-studio-capitol-hill',
    title: 'Design Studio on Capitol Hill',
    propertyType: 'city', city: 'Seattle', state: 'WA',
    pricePerNight: 145, cleaningFee: 55, maxGuests: 2, bedrooms: 0, beds: 1, bathrooms: 1,
    petsAllowed: false,
    amenities: ['wifi', 'workspace', 'kitchen'],
    highlights: ['workspace', 'wifi', 'kitchen'],
    rating: 4.7, reviewCount: 208,
    description: 'A bright, Scandinavian-style studio on the top floor of a new building, with a standing desk and gigabit Wi-Fi. Made for a work trip with good coffee on every corner.',
    surroundings: 'Two blocks from the Capitol Hill light rail station and Cal Anderson Park. Pike Place Market is a twenty-minute walk downhill.',
    vibe: ['modern', 'walkable', 'lively', 'stylish'],
    photos: ['seattleStudio', 'apartmentBlock', 'livingGreenOffice', 'bedHotel', 'bathGlass'],
    host: 'theo-park', cancellationPolicy: 'flexible',
    houseRules: rules({checkInTime: '15:00', additionalRules: ['Self check-in with a keypad. The code arrives 48 hours before check-in.']}),
  },
  {
    slug: 'brick-loft-west-loop',
    title: 'Brick Loft in the West Loop',
    propertyType: 'city', city: 'Chicago', state: 'IL',
    pricePerNight: 210, cleaningFee: 85, maxGuests: 4, bedrooms: 2, beds: 2, bathrooms: 2,
    petsAllowed: true,
    amenities: ['wifi', 'workspace', 'kitchen', 'ac', 'parking'],
    highlights: ['workspace', 'pets', 'wifi', 'parking'],
    rating: 4.6, reviewCount: 173,
    description: 'An old warehouse loft with exposed brick, timber beams, and a wall of books. Restaurant Row is outside the door, and the Loop is a short train ride.',
    surroundings: 'On Randolph Street\'s Restaurant Row, which stays busy until late. The Green Line and Fulton Market are a five-minute walk.',
    vibe: ['lively', 'walkable', 'stylish', 'industrial'],
    photos: ['chicagoLoft', 'chicagoSkyline', 'livingGreenSofa', 'bedConcrete', 'kitchenWhite'],
    host: 'theo-park', cancellationPolicy: 'moderate',
    houseRules: rules({additionalRules: ['One garage parking spot is included.', 'Dogs are welcome; there is a dog run on the roof.']}),
  },
  {
    slug: 'high-rise-midtown',
    title: 'High-Rise Suite in Midtown',
    propertyType: 'city', city: 'New York', state: 'NY',
    pricePerNight: 345, cleaningFee: 120, maxGuests: 4, bedrooms: 1, beds: 2, bathrooms: 1.5,
    petsAllowed: false,
    amenities: ['wifi', 'workspace', 'kitchen', 'ac'],
    highlights: ['workspace', 'ac', 'wifi', 'kitchen'],
    rating: 4.5, reviewCount: 131,
    description: 'A suite on the 38th floor with double-height windows over the Midtown skyline. Wake up above the city and walk to Central Park and Broadway.',
    surroundings: 'Two blocks from Columbus Circle and the south end of Central Park. Times Square and the theaters are a ten-minute walk.',
    vibe: ['views', 'lively', 'luxury', 'walkable'],
    photos: ['midtownHighRise', 'nySkyline', 'livingGrey', 'bedChannel', 'bathDark'],
    host: 'daniel-okafor', cancellationPolicy: 'strict',
    houseRules: rules({checkInTime: '16:00', additionalRules: ['Building doorman checks ID at arrival.']}),
  },
]
