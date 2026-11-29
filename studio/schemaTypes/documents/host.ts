import {defineField, defineType} from 'sanity'
import {UserIcon} from '@sanity/icons/User'

export const host = defineType({
  name: 'host',
  type: 'document',
  icon: UserIcon,
  fields: [
    defineField({name: 'name', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {source: 'name'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'photo',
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
    defineField({name: 'isSuperhost', title: 'Superhost', type: 'boolean', initialValue: false}),
    defineField({
      name: 'joinedYear',
      type: 'number',
      validation: (rule) => rule.integer().min(2008).max(new Date().getFullYear()),
    }),
    defineField({name: 'bio', type: 'text', rows: 3, validation: (rule) => rule.max(400)}),
  ],
  preview: {
    select: {title: 'name', superhost: 'isSuperhost', media: 'photo'},
    prepare: ({title, superhost, media}) => ({
      title,
      subtitle: superhost ? 'Superhost' : undefined,
      media,
    }),
  },
})
