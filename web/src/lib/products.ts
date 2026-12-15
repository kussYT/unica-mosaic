import { getPayload } from 'payload'
import config from '@payload-config'
import { framesMap } from './cover-style'
import { getSellableProductStocks } from './product-inventory'

export async function getPublishedProducts(slug?: string) {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) return []
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'products',
    overrideAccess: false,
    draft: false,
    depth: 1,
    pagination: false,
    sort: 'title',
    ...(slug ? { where: { slug: { equals: slug } } } : {}),
  })
  const stocks = await getSellableProductStocks(payload, docs.map(({ id }) => id))
  return docs.map((item) => ({
    ...item,
    stock: stocks.get(item.id) ?? item.stock,
    photos: (item.photos ?? []).flatMap((photo) => {
      const frames = framesMap((item as { photosFrames?: unknown }).photosFrames)
      return typeof photo === 'object' && photo.url && photo.mimeType?.startsWith('image/')
        ? [{ id: photo.id, url: photo.url, alt: photo.alt, width: photo.width, height: photo.height, ...frames[String(photo.id)] }]
        : []
    }),
  }))
}
