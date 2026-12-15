import { editorial, type EditorialPage } from '@/data/editorial'
import { appliedCover, frameFromFields, framesMap } from '@/lib/cover-style'

type Section = (typeof editorial)[EditorialPage]['sections'][number]
type KeysOf<T> = T extends { fields: infer F } ? keyof F : never
type EditorialKey = KeysOf<Section>
type PageKey<P extends EditorialPage> = KeysOf<(typeof editorial)[P]['sections'][number]>

export type EditorialImage = { url: string; alt: string; width?: number; height?: number; id?: number; x?: number; y?: number; zoom?: number }
export { appliedCover }
export type EditorialSection = { id?: string | null; title: string; text?: string | null; photo?: EditorialImage }

function readImage(value: unknown): EditorialImage | undefined {
  if (!value || typeof value !== 'object') return
  const { url, mimeType, alt, width, height } = value as Record<string, unknown>
  if (typeof url !== 'string' || typeof mimeType !== 'string' || !mimeType.startsWith('image/')) return
  const id = typeof (value as { id?: unknown }).id === 'number' ? (value as { id: number }).id : undefined
  return {
    url, alt: typeof alt === 'string' ? alt : '',
    width: typeof width === 'number' ? width : undefined,
    height: typeof height === 'number' ? height : undefined,
    id, x: 50, y: 50, zoom: 1,
  }
}

export type EditorialData = Record<string, unknown>

const titleKeys = new Set([
  'heroTitle', 'heroAccent', 'universeTitle', 'universeAccent', 'creationsTitle', 'workshopsTitle',
  'catalogueTitle', 'catalogueAccent', 'calendarTitle', 'calendarAccent', 'studioTitle', 'studioAccent',
  'contactTitle', 'title', 'accent', 'eyebrow', 'listTitle', 'listAccent', 'stepsTitle', 'faqTitle',
  'faqAccent', 'emptyTitle', 'formTitle', 'anniversaireTitle', 'teamTitle', 'evenementTitle', 'evjfTitle',
  'footerTitle', 'footerAccent', 'footerSignature', 'caption',
])

export function plainTitle(value: string) {
  return value.replace(/\.\n/g, '\n').replace(/\. /g, ' ').replace(/\.$/g, '').replace(/ {2,}/g, ' ').trim()
}

export function resolveEditorial<P extends EditorialPage>(slug: P, data: EditorialData) {
  const defaults = Object.assign({}, ...editorial[slug].sections.map(({ fields }) => fields)) as
    Partial<Record<EditorialKey, readonly [string, string]>>
  const media = (key: PageKey<P>) => data[key as string]
  return {
    text: (key: PageKey<P>) => {
      const value = media(key)
      const raw = typeof value === 'string' && value.trim() ? value.trim() : (defaults[key as EditorialKey]?.[1] ?? '')
      return titleKeys.has(String(key)) ? plainTitle(raw) : raw
    },
    image: (key: PageKey<P>) => {
      const image = readImage(media(key))
      if (!image) return
      const frame = frameFromFields(data, String(key))
      return { ...image, ...frame }
    },
    photos: (key: PageKey<P>) => {
      const values = media(key)
      const frames = framesMap(data[`${String(key)}Frames`])
      return Array.isArray(values) ? values.flatMap((item) => {
        const image = readImage(item)
        if (!image) return []
        return [{ ...image, ...(image.id ? frames[String(image.id)] : undefined) }]
      }) : []
    },
    video: (key: PageKey<P>) => {
      const value = media(key)
      if (!value || typeof value !== 'object') return
      const { url, mimeType } = value as Record<string, unknown>
      if (typeof url === 'string' && (mimeType === 'video/mp4' || mimeType === 'video/webm')) return { url, mimeType }
    },
    hideIntro: data.hideIntro === true,
    extraSections: Array.isArray(data.extraSections)
      ? (data.extraSections as Array<EditorialSection & Record<string, unknown>>).map((block) => ({
        ...block,
        title: plainTitle(block.title || ''),
        photo: (() => {
          const image = readImage(block.photo)
          return image ? { ...image, ...frameFromFields(block, 'photo') } : undefined
        })(),
      }))
      : [],
  }
}
