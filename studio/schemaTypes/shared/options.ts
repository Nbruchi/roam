// Option lists for typed, filterable fields. Values mirror the app's src/data/amenities.ts keys.

export const AMENITY_OPTIONS = [
  {title: 'Hot Tub', value: 'hotTub'},
  {title: 'Pool', value: 'pool'},
  {title: 'Ocean View', value: 'oceanView'},
  {title: 'Fireplace', value: 'fireplace'},
  {title: 'Wi-Fi', value: 'wifi'},
  {title: 'Kitchen', value: 'kitchen'},
  {title: 'Parking', value: 'parking'},
  {title: 'Workspace', value: 'workspace'},
  {title: 'A/C', value: 'ac'},
  {title: 'Fire Pit', value: 'firePit'},
  {title: 'Beach Access', value: 'beachAccess'},
  {title: 'Forest View', value: 'forestView'},
  {title: 'Mountain View', value: 'mountainView'},
  {title: 'Lake View', value: 'lakeView'},
]

/** A highlight is an amenity the stay has, or "pets" when pets are allowed. */
export const HIGHLIGHT_OPTIONS = [...AMENITY_OPTIONS, {title: 'Pet Friendly', value: 'pets'}]

export const PROPERTY_TYPES = [
  {title: 'Cabin', value: 'cabin'},
  {title: 'Beach', value: 'beach'},
  {title: 'City', value: 'city'},
  {title: 'Villa', value: 'villa'},
  {title: 'Apartment', value: 'apartment'},
  {title: 'Unique stay', value: 'unique'},
  {title: 'Farm', value: 'farm'},
  {title: 'Lodge', value: 'lodge'},
]

export const US_STATES = (
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'
).split(' ')

export const POLICY_TOPICS = [
  'booking',
  'payments',
  'cancellation',
  'pets',
  'safety',
  'conduct',
  'accessibility',
  'support',
].map((value) => ({title: value.charAt(0).toUpperCase() + value.slice(1), value}))

/** 24-hour "HH:mm". */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
