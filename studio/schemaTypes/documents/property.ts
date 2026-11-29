import {defineArrayMember, defineField, defineType} from 'sanity'
import {HomeIcon} from '@sanity/icons/Home'

import {
  AMENITY_OPTIONS,
  HIGHLIGHT_OPTIONS,
  PROPERTY_TYPES,
  TIME_PATTERN,
  US_STATES,
} from '../shared/options'

const timeField = (name: string, title: string, required = false) =>
  defineField({
    name,
    title,
    type: 'string',
    description: '24-hour time, e.g. 15:00',
    validation: (rule) => {
      const r = rule.regex(TIME_PATTERN, {name: 'HH:mm'})
      return required ? r.required() : r
    },
  })

export const property = defineType({
  name: 'property',
  title: 'Stay',
  type: 'document',
  icon: HomeIcon,
  groups: [
    {name: 'basics', title: 'Basics', default: true},
    {name: 'details', title: 'Details'},
    {name: 'photos', title: 'Photos'},
    {name: 'rules', title: 'Rules and policy'},
  ],
  fields: [
    defineField({
      name: 'title',
      type: 'string',
      group: 'basics',
      validation: (rule) => rule.required().max(60),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      group: 'basics',
      description: 'Stable identity used in app links and by the seed script.',
      options: {source: 'title', maxLength: 96},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'propertyType',
      type: 'string',
      group: 'basics',
      options: {list: PROPERTY_TYPES, layout: 'radio', direction: 'horizontal'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'location',
      type: 'object',
      group: 'basics',
      options: {columns: 2},
      fields: [
        defineField({name: 'city', type: 'string', validation: (rule) => rule.required()}),
        defineField({
          name: 'state',
          type: 'string',
          options: {list: US_STATES},
          validation: (rule) => rule.required(),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'pricePerNight',
      type: 'number',
      group: 'basics',
      description: 'US dollars.',
      validation: (rule) => rule.required().integer().min(1),
    }),
    defineField({
      name: 'cleaningFee',
      type: 'number',
      group: 'basics',
      description: 'US dollars, charged once per booking.',
      initialValue: 0,
      validation: (rule) => rule.required().integer().min(0),
    }),
    defineField({
      name: 'host',
      type: 'reference',
      group: 'basics',
      to: [{type: 'host'}],
      validation: (rule) => rule.required(),
    }),

    defineField({
      name: 'maxGuests',
      type: 'number',
      group: 'details',
      validation: (rule) => rule.required().integer().min(1),
    }),
    defineField({
      name: 'bedrooms',
      type: 'number',
      group: 'details',
      description: '0 for a studio.',
      validation: (rule) => rule.required().integer().min(0),
    }),
    defineField({
      name: 'beds',
      type: 'number',
      group: 'details',
      validation: (rule) => rule.required().integer().min(1),
    }),
    defineField({
      name: 'bathrooms',
      type: 'number',
      group: 'details',
      validation: (rule) =>
        rule
          .required()
          .min(0.5)
          .custom((v) => (v === undefined || Number.isInteger(v * 2) ? true : 'Use steps of 0.5')),
    }),
    defineField({
      name: 'petsAllowed',
      type: 'boolean',
      group: 'details',
      initialValue: false,
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'amenities',
      type: 'array',
      group: 'details',
      of: [defineArrayMember({type: 'string'})],
      options: {list: AMENITY_OPTIONS, layout: 'grid'},
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'highlights',
      type: 'array',
      group: 'details',
      description: 'Shown as tags. Cards show the first two; the stay page shows all.',
      of: [defineArrayMember({type: 'string'})],
      options: {list: HIGHLIGHT_OPTIONS, layout: 'grid'},
      validation: (rule) =>
        rule
          .required()
          .min(2)
          .max(4)
          .unique()
          .custom((highlights, context) => {
            const doc = context.document as {amenities?: string[]; petsAllowed?: boolean} | undefined
            const missing = (highlights as string[] | undefined)?.filter((h) =>
              h === 'pets' ? !doc?.petsAllowed : !doc?.amenities?.includes(h),
            )
            return missing?.length ? `Not offered by this stay: ${missing.join(', ')}` : true
          }),
    }),
    defineField({
      name: 'rating',
      type: 'number',
      group: 'details',
      validation: (rule) => rule.min(0).max(5).precision(1),
    }),
    defineField({
      name: 'reviewCount',
      type: 'number',
      group: 'details',
      initialValue: 0,
      validation: (rule) => rule.integer().min(0),
    }),
    defineField({
      name: 'description',
      type: 'text',
      group: 'details',
      rows: 5,
      description: 'Search ranking reads this, so describe the place, feel, and setting plainly.',
      validation: (rule) => rule.required().min(80).max(700),
    }),
    defineField({
      name: 'surroundings',
      type: 'text',
      group: 'details',
      rows: 3,
      description: 'What is nearby: landscape, noise, walking distance. Search ranking reads this.',
      validation: (rule) => rule.max(500),
    }),
    defineField({
      name: 'vibe',
      type: 'array',
      group: 'details',
      description: 'Soft words like quiet, cozy, secluded. They rank results and never filter them.',
      of: [defineArrayMember({type: 'string'})],
      options: {layout: 'tags'},
      validation: (rule) => rule.min(3).max(8).unique(),
    }),
    defineField({
      name: 'facts',
      type: 'array',
      group: 'details',
      description:
        "Short, checkable facts the copy may use. Generated copy can't say anything that isn't here or in the typed fields.",
      of: [
        defineArrayMember({
          type: 'string',
          validation: (rule) => rule.min(3).max(80),
        }),
      ],
      validation: (rule) => rule.required().min(3).max(12).unique(),
    }),

    defineField({
      name: 'photos',
      type: 'array',
      group: 'photos',
      description: 'The first photo is the cover.',
      of: [
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [
            defineField({
              name: 'alt',
              title: 'Alternative text',
              type: 'string',
              validation: (rule) => rule.required(),
            }),
          ],
        }),
      ],
      validation: (rule) => rule.required().min(1).max(30),
    }),

    defineField({
      name: 'cancellationPolicy',
      type: 'reference',
      group: 'rules',
      to: [{type: 'cancellationPolicy'}],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'houseRules',
      type: 'object',
      group: 'rules',
      description: 'Shown to guests word for word.',
      fields: [
        timeField('checkInTime', 'Check-in time', true),
        timeField('checkOutTime', 'Check-out time', true),
        timeField('quietHoursStart', 'Quiet hours start'),
        timeField('quietHoursEnd', 'Quiet hours end'),
        defineField({name: 'smokingAllowed', type: 'boolean', initialValue: false}),
        defineField({name: 'partiesAllowed', type: 'boolean', initialValue: false}),
        defineField({
          name: 'additionalRules',
          type: 'array',
          of: [defineArrayMember({type: 'text', rows: 2})],
        }),
      ],
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    select: {
      title: 'title',
      city: 'location.city',
      state: 'location.state',
      price: 'pricePerNight',
      media: 'photos.0',
    },
    prepare: ({title, city, state, price, media}) => ({
      title,
      subtitle: [city && state ? `${city}, ${state}` : city, price ? `$${price}/night` : null]
        .filter(Boolean)
        .join(' · '),
      media,
    }),
  },
})
