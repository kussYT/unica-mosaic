import { getPayload } from 'payload'

import config from '@payload-config'
import { works } from '@/data/site'
import { framesMap } from '@/lib/cover-style'

export type GalleryImage = {
  key: string
  title: string
  alt: string
  description?: string | null
  src: string
  srcSet?: string
  preview: string
  width?: number
  height?: number
  x?: number
  y?: number
  zoom?: number
}

const fallback: GalleryImage[] = works.map((work) => ({
  key: work.image,
  title: work.title,
  alt: work.alt,
  src: `/images/${work.image}-960.webp`,
  srcSet: `/images/${work.image}-480.webp 480w, /images/${work.image}-960.webp 960w, /images/${work.image}-1600.webp 1600w`,
  preview: `/images/${work.image}-1600.webp`,
}))

export async function getPublicRealisations(): Promise<GalleryImage[]> {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) return fallback
  try {
    const payload = await getPayload({ config })
    const { docs } = await payload.find({
      collection: 'realisations',
      overrideAccess: false,
      draft: false,
      depth: 1,
      pagination: false,
      sort: '-createdAt',
    })
    const images = docs.flatMap((work) => {
      const frames = framesMap((work as { photosFrames?: unknown }).photosFrames)
      const photo = (work.photos ?? []).find((item) => (
        typeof item === 'object' && Boolean(item.url) && Boolean(item.mimeType?.startsWith('image/'))
      ))
      if (!photo || typeof photo !== 'object' || !photo.url) return []
      return [{
        key: String(work.id),
        title: work.title,
        description: work.description,
        alt: photo.alt,
        src: photo.url,
        preview: photo.url,
        width: photo.width ?? undefined,
        height: photo.height ?? undefined,
        ...frames[String(photo.id)],
      }]
    })
    return images
  } catch (error) {
    console.error('Galerie Payload indisponible, conservation des photos du site.', error)
    return fallback
  }
}
