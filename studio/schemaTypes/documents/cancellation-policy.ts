import {defineField, defineType} from 'sanity'
import {CalendarIcon} from '@sanity/icons/Calendar'

export const cancellationPolicy = defineType({
  name: 'cancellationPolicy',
  type: 'document',
  icon: CalendarIcon,
  fields: [
    defineField({
      name: 'name',
      type: 'string',
      description: 'e.g. Flexible, Moderate, Strict',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {source: 'name'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'headline',
      type: 'string',
      description: 'Card title, e.g. "Free cancellation".',
      validation: (rule) => rule.required().max(40),
    }),
    defineField({
      name: 'summary',
      type: 'string',
      description: 'Card line, e.g. "Full refund up to 7 days before check-in."',
      validation: (rule) => rule.required().max(80),
    }),
    defineField({
      name: 'fullRefundDaysBefore',
      type: 'number',
      description: 'Days before check-in a guest can cancel for a full refund.',
      validation: (rule) => rule.required().integer().min(0),
    }),
    defineField({
      name: 'terms',
      type: 'text',
      rows: 8,
      description: 'Full wording, shown to guests word for word.',
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {select: {title: 'name', subtitle: 'summary'}},
})
