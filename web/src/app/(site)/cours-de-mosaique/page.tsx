import type { Metadata } from 'next'
import { getPayload } from 'payload'

import config from '@payload-config'
import { CoursContent, type CoursSaved } from '@/components/CoursContent'
import { pageMeta } from '@/lib/meta'
import '@/styles/agenda.css'

export const dynamic = 'force-dynamic'

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const fallback: CoursSaved = {
  id: 0,
  published: false,
  title: 'Cours de mosaïque',
  sessionOne: 'Février',
  sessionTwo: 'Mars',
  sessionThree: 'Avril',
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const payload = await getPayload({ config })
    const page = await payload.findGlobal({ slug: 'page-cours', depth: 0 })
    if (page.published) {
      return pageMeta(clean(page.seoTitle) || clean(page.title) || 'Cours de mosaïque', clean(page.seoDescription) || clean(page.subtitle) || 'Cours de mosaïque à l’atelier UNICA. Demande sans paiement en ligne.')
    }
  } catch {
    // La page reste descriptible sans la base.
  }
  return pageMeta('Cours de mosaïque', 'Page en préparation. Aucun tarif n’est publié.')
}

export default async function MosaicLessonsPage() {
  let saved: CoursSaved = fallback
  try {
    const payload = await getPayload({ config })
    saved = await payload.findGlobal({ slug: 'page-cours', depth: 1 }) as CoursSaved
  } catch {
    saved = fallback
  }
  return <CoursContent saved={saved} />
}
