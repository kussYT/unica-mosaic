import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import path from 'path'
import { fileURLToPath } from 'url'

import { isAdmin, isStaff } from '../access/roles'
import { videoUploadError } from '../lib/media-limits'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const guardVideo: CollectionBeforeChangeHook = ({ data, req }) => {
  const file = req.file
  if (!file) return data
  const reason = videoUploadError({
    mimetype: file.mimetype,
    size: file.size,
    data: file.data,
  })
  if (reason) throw new Error(reason)
  return data
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Média', plural: 'Médias' },
  admin: {
    group: 'Créations et médias',
    description: 'Les vidéos sont limitées à 30 Mo et au format MP4. Les photos déjà utilisées par une page ne doivent pas être supprimées.',
  },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: () => true,
    update: isStaff,
  },
  upload: {
    staticDir: path.resolve(dirname, '../../media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'video/mp4', 'video/webm', 'video/quicktime'],
    crop: false,
    focalPoint: false,
  },
  hooks: { beforeChange: [guardVideo] },
  fields: [
    {
      name: 'alt',
      label: 'Texte alternatif',
      type: 'text',
      required: true,
    },
  ],
}
