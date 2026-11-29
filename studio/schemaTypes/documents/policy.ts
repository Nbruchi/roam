import {defineField, defineType} from 'sanity'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'

import {POLICY_TOPICS} from '../shared/options'

/** A Roam-wide policy. Read by the policy knowledge endpoint, not referenced from stays. */
export const policy = defineType({
  name: 'policy',
  title: 'Roam policy',
  type: 'document',
  icon: DocumentTextIcon,
  fields: [
    defineField({name: 'title', type: 'string', validation: (rule) => rule.required()}),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {source: 'title'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'topic',
      type: 'string',
      options: {list: POLICY_TOPICS},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'body',
      type: 'text',
      rows: 12,
      description: 'Shown to guests word for word.',
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {select: {title: 'title', subtitle: 'topic'}},
})
