import type {StructureResolver} from 'sanity/structure'
import {CogIcon} from '@sanity/icons/Cog'

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      S.listItem()
        .title('Booking settings')
        .id('bookingSettings')
        .icon(CogIcon)
        .child(S.document().schemaType('bookingSettings').documentId('bookingSettings')),
      S.divider(),
      S.documentTypeListItem('property').title('Stays'),
      S.documentTypeListItem('host').title('Hosts'),
      S.documentTypeListItem('cancellationPolicy').title('Cancellation policies'),
      S.documentTypeListItem('policy').title('Roam policies'),
    ])
