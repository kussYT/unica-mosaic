import type { CollectionConfig } from 'payload'

import { publishedOrStaff } from '../access/published'
import { isAdmin, isStaff } from '../access/roles'

export const Realisations: CollectionConfig = {
  slug: 'realisations',
  labels: { singular: 'Réalisation', plural: 'Réalisations' },
  admin: { useAsTitle: 'title', group: 'Créations et médias', defaultColumns: ['title', '_status'] },
  defaultSort: '-createdAt',
  versions: { drafts: true },
  access: { read: publishedOrStaff, create: isStaff, update: isStaff, delete: isAdmin },
  fields: [
    { name: 'title', label: 'Titre', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'displayOrder', type: 'number', min: 0, defaultValue: 100, required: true, admin: { hidden: true } },
    {
      name: 'photos',
      label: 'Photo',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: 1,
      required: true,
      filterOptions: { mimeType: { contains: 'image/' } },
    },
    {
      name: 'photosFrame',
      type: 'ui',
      admin: {
        components: { Field: './components/admin/PhotoFrame#PhotoFrame' },
        custom: { ratio: 3 / 4, many: true },
      },
    },
    { name: 'photosFrames', type: 'json', admin: { hidden: true } },
  ],
}
