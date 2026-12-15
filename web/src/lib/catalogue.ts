import { getPayload } from 'payload'

import config from '@payload-config'
import { workshops as staticWorkshops } from '@/data/site'
import { effectiveCalendarState, getRemainingSeatsBySessionIds } from '@/lib/availability'
import { framesMap } from '@/lib/cover-style'
import type { CalendarSession } from '@/lib/calendar'

export type PublicWorkshop = {
  slug: string
  name: string
  label: string
  intro: string
  description: string
  detail: string
  alt: string
  image: string | null
  imageUrl: string | null
  photos: { url: string; alt: string; x?: number; y?: number; zoom?: number }[]
  coverX: number
  coverY: number
  coverZoom: number
  homeDisplay: 'image' | 'carousel'
  tone: string
  priceCents: number | null
  priceUnit: 'person' | 'duo'
  depositCents: number | null
  durationMinutes: number | null
  practicalInfo: string | null
  seatsMessage: string | null
  fullMessage: string | null
  showPracticalInfo: boolean
  practicalMediaUrl: string | null
  practicalMediaKind: 'image' | 'video' | null
  practicalMediaAlt: string | null
}

export type PublicSession = {
  id: string
  workshopSlug: string
  workshopTitle: string
  startsAt: string
  endsAt: string
  place: string | null
  capacity: number | null
  remainingSeats: number | null
  priceCents: number | null
  depositCents: number | null
  state: 'scheduled' | 'full' | 'cancelled'
}

const tones: Record<string, string> = {
  'recolle-toi-meuf': 'pink',
  'pixel-kids': 'blush',
  'ma-croix-mes-couleurs': 'plum',
  'numero-de-maison': 'cream',
}

const staticCatalogue = (): PublicWorkshop[] =>
  staticWorkshops.map((workshop) => ({
    slug: workshop.slug,
    name: workshop.name,
    label: workshop.label,
    intro: workshop.intro,
    description: workshop.description,
    detail: workshop.detail,
    alt: workshop.alt,
    image: workshop.image,
    imageUrl: null,
    photos: [],
    coverX: 50,
    coverY: 50,
    coverZoom: 1,
    homeDisplay: 'image',
    tone: workshop.tone,
    priceCents: null,
    priceUnit: 'person',
    depositCents: null,
    durationMinutes: null,
    practicalInfo: null,
    seatsMessage: null,
    fullMessage: null,
    showPracticalInfo: true,
    practicalMediaUrl: null,
    practicalMediaKind: null,
    practicalMediaAlt: null,
  }))

const mediaFile = (value: unknown): { url: string; alt: string; kind: 'image' | 'video' } | null => {
  if (!value || typeof value !== 'object') return null
  const media = value as { url?: string; alt?: string; mimeType?: string }
  if (!media.url) return null
  return {
    url: media.url,
    alt: media.alt || '',
    kind: media.mimeType?.startsWith('video/') ? 'video' : 'image',
  }
}

const mediaUrl = (value: unknown): { url: string; alt: string } | null => {
  const file = mediaFile(value)
  if (!file || file.kind === 'video') return null
  return { url: file.url, alt: file.alt }
}

const payloadConfigured = () => Boolean(process.env.PAYLOAD_SECRET && process.env.DATABASE_URL)

export async function getPublicWorkshops(): Promise<PublicWorkshop[]> {
  const catalogue = new Map(staticCatalogue().map((workshop) => [workshop.slug, workshop]))
  if (!payloadConfigured()) return [...catalogue.values()]
  try {
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'workshops',
      depth: 1,
      limit: 100,
      overrideAccess: false,
      sort: 'title',
    })
    const fromPayload: PublicWorkshop[] = []
    for (const doc of result.docs) {
      if (doc._status === 'draft') continue
      const galleryFrames = framesMap((doc as { galleryFrames?: unknown }).galleryFrames)
      const photos = (doc.gallery ?? []).flatMap((item) => {
        const photo = mediaUrl(item)
        if (!photo) return []
        const id = typeof item === 'object' && item && 'id' in item ? String(item.id) : ''
        return [{ ...photo, ...galleryFrames[id] }]
      })
      const cover = mediaUrl(doc.cover)
      const first = cover ?? photos[0]
      const current = catalogue.get(doc.slug)
      fromPayload.push({
        slug: doc.slug,
        name: doc.slug === 'recolle-toi-meuf' ? 'Recolle-toi Meuf' : doc.title,
        label: doc.label || current?.label || 'ATELIER',
        intro: doc.summary,
        description: doc.description,
        detail: doc.practicalInfo || current?.detail || '',
        alt: first?.alt || current?.alt || doc.title,
        image: first ? null : current?.image || null,
        imageUrl: first?.url || null,
        photos,
        coverX: typeof doc.coverX === 'number' ? doc.coverX : 50,
        coverY: typeof doc.coverY === 'number' ? doc.coverY : 50,
        coverZoom: typeof doc.coverZoom === 'number' && doc.coverZoom >= 1 ? doc.coverZoom : 1,
        homeDisplay: doc.homeDisplay === 'carousel' ? 'carousel' : 'image',
        tone: doc.tone || current?.tone || tones[doc.slug] || 'pink',
        priceCents: typeof doc.priceCents === 'number' ? doc.priceCents : null,
        priceUnit: doc.priceUnit === 'duo' ? 'duo' : 'person',
        depositCents: typeof doc.depositCents === 'number' ? doc.depositCents : null,
        durationMinutes: typeof doc.durationMinutes === 'number' ? doc.durationMinutes : null,
        practicalInfo: doc.practicalInfo || null,
        seatsMessage: doc.seatsMessage?.trim() || null,
        fullMessage: doc.fullMessage?.trim() || null,
        showPracticalInfo: doc.showPracticalInfo !== false,
        practicalMediaUrl: (typeof doc.practicalMedia === 'object' && doc.practicalMedia ? mediaFile(doc.practicalMedia)?.url : null)
          || (typeof doc.practicalVideoPath === 'string' && doc.practicalVideoPath.trim() ? doc.practicalVideoPath.trim() : null),
        practicalMediaKind: typeof doc.practicalMedia === 'object' && doc.practicalMedia
          ? mediaFile(doc.practicalMedia)?.kind || null
          : doc.practicalVideoPath ? 'video' : null,
        practicalMediaAlt: typeof doc.practicalMedia === 'object' && doc.practicalMedia
          ? mediaFile(doc.practicalMedia)?.alt || null
          : null,
      })
    }
    if (fromPayload.length > 0) return fromPayload
  } catch (error) {
    console.error('Catalogue Payload indisponible, conservation du contenu statique.', error)
  }
  return [...catalogue.values()]
}

export async function getCalendarSessions(slug?: string): Promise<CalendarSession[]> {
  const [sessions, workshops] = await Promise.all([getUpcomingSessions(slug), getPublicWorkshops()])
  const bySlug = new Map(workshops.map((workshop) => [workshop.slug, workshop]))
  return sessions.map((session) => {
    const workshop = bySlug.get(session.workshopSlug)
    return {
      ...session,
      label: workshop?.label || 'ATELIER',
      summary: workshop?.intro || '',
      image: workshop?.image || null,
      imageUrl: workshop?.imageUrl || null,
      coverX: workshop?.coverX ?? 50,
      coverY: workshop?.coverY ?? 50,
      coverZoom: workshop?.coverZoom ?? 1,
      alt: workshop?.alt || session.workshopTitle,
      tone: workshop?.tone || 'pink',
      priceCents: workshop?.priceCents ?? null,
      priceUnit: workshop?.priceUnit === 'duo' ? 'duo' : 'person',
      depositCents: workshop?.depositCents ?? null,
      durationMinutes: workshop?.durationMinutes ?? null,
      seatsMessage: workshop?.seatsMessage ?? null,
      fullMessage: workshop?.fullMessage ?? null,
    }
  })
}

export async function getUpcomingSessions(slug?: string): Promise<PublicSession[]> {
  if (!payloadConfigured()) return []
  try {
    const payload = await getPayload({ config })
    const now = new Date().toISOString()
    const result = await payload.find({
      collection: 'sessions',
      depth: 1,
      limit: 100,
      overrideAccess: false,
      sort: 'startsAt',
      where: {
        and: [
          { startsAt: { greater_than_equal: now } },
          { state: { not_equals: 'cancelled' } },
          { visibleOnSite: { not_equals: false } },
          ...(slug ? [{ 'workshop.slug': { equals: slug } }] : []),
        ],
      },
    })
    const mapped = result.docs.flatMap((doc) => {
      const workshop = doc.workshop
      if (!workshop || typeof workshop !== 'object') return []
      if (slug && workshop.slug !== slug) return []
      if (doc.visibleOnSite === false) return []
      return [
        {
          id: String(doc.id),
          workshopSlug: workshop.slug,
          workshopTitle: workshop.slug === 'recolle-toi-meuf' ? 'Recolle-toi Meuf' : workshop.title,
          startsAt: doc.startsAt,
          endsAt: doc.endsAt,
          place: doc.place || null,
          capacity: typeof doc.capacity === 'number' ? doc.capacity : null,
          remainingSeats: null as number | null,
          priceCents: typeof workshop.priceCents === 'number' ? workshop.priceCents : null,
          depositCents: typeof workshop.depositCents === 'number' ? workshop.depositCents : null,
          state: doc.state as PublicSession['state'],
        },
      ]
    })
    const remainingById = await getRemainingSeatsBySessionIds(
      payload,
      mapped.map((session) => session.id),
    )
    return mapped.map((session) => {
      const remainingSeats = remainingById.has(session.id) ? remainingById.get(session.id)! : null
      return {
        ...session,
        remainingSeats,
        state: effectiveCalendarState(session.state, remainingSeats),
      }
    })
  } catch (error) {
    console.error('Sessions Payload indisponibles.', error)
    return []
  }
}

export { formatDuration, formatEuros } from '@/lib/calendar'

const paris = { timeZone: 'Europe/Paris' }

export const formatSessionWhen = (startsAt: string, endsAt: string) => {
  const start = new Date(startsAt)
  const end = new Date(endsAt)
  const day = new Intl.DateTimeFormat('fr-FR', { ...paris, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(start)
  const time = new Intl.DateTimeFormat('fr-FR', { ...paris, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(start)
  const endTime = new Intl.DateTimeFormat('fr-FR', { ...paris, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(end)
  return `${day}, ${time} – ${endTime}`
}
