import {defineField, defineType} from 'sanity'
import {CogIcon} from '@sanity/icons/Cog'

/** Singleton (_id "bookingSettings"): Roam-wide booking values. */
export const bookingSettings = defineType({
  name: 'bookingSettings',
  type: 'document',
  icon: CogIcon,
  fields: [
    defineField({
      name: 'serviceFeePercent',
      title: 'Service fee (%)',
      type: 'number',
      description: 'Percent of the nightly subtotal.',
      validation: (rule) => rule.required().min(0).max(25),
    }),
  ],
  preview: {prepare: () => ({title: 'Booking settings'})},
})
