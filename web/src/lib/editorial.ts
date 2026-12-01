import { cache } from 'react'
import { getPayload } from 'payload'
import config from '@payload-config'

import type { EditorialPage } from '@/data/editorial'
import type { EditorialData } from '@/data/editorial-content'

export const getEditorialData = cache(async (slug: EditorialPage): Promise<EditorialData> => {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) return {}
  const payload = await getPayload({ config })
  const { id, createdAt, updatedAt, ...content } = await payload.findGlobal({ slug, overrideAccess: false, depth: 1 })
  return content
})
