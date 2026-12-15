import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import path from 'path'
import { fileURLToPath } from 'url'

import { isAdmin, isStaff } from '../access/roles'
import { videoUploadError } from '../lib/media-limits'
import { optimizeIncomingMedia } from '../lib/optimize-upload'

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
    description: 'Les nouvelles photos sont converties en WebP (2 560 px, 50 Mo maximum avant traitement). Les vidéos restent en MP4, 30 Mo. Les photos déjà utilisées par une page ne doivent pas être supprimées.',
    defaultColumns: ['filename', 'alt', 'mimeType', 'filesize', 'updatedAt'],
  },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: () => true,
    update: isStaff,
  },
  upload: {
    staticDir: path.resolve(dirname, '../../media'),
    mimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/svg+xml',
      'image/heic',
      'image/heif',
      'image/heic-sequence',
      'image/heif-sequence',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ],
    crop: false,
    focalPoint: false,
  },
  hooks: { beforeOperation: [optimizeIncomingMedia], beforeChange: [guardVideo] },
  fields: [
    {
      name: 'optimisationPhoto',
      type: 'ui',
      admin: {
        disableListColumn: true,
        components: {
          Field: './components/admin/ImageOptimizeNote#ImageOptimizeNote',
        },
      },
    },
    {
      name: 'alt',
      label: 'Texte alternatif',
      type: 'text',
      required: true,
    },
  ],
}
