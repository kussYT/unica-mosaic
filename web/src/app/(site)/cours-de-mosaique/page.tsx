import type { Metadata } from 'next'
import { getPayload } from 'payload'

import config from '@payload-config'
import { ArrowNorthEast } from '@/components/Icons'
import { SiteLink } from '@/components/SiteLink'
import { plainTitle } from '@/data/editorial-content'
import { pageMeta } from '@/lib/meta'
import type { PageCours } from '@/payload-types'
import '@/styles/agenda.css'

export const dynamic = 'force-dynamic'

type MediaFile = { url?: string | null; alt?: string | null; mimeType?: string | null }

const fileOf = (value: unknown): MediaFile | null => {
  if (!value || typeof value !== 'object') return null
  const file = value as MediaFile
  return file.url ? file : null
}

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export async function generateMetadata(): Promise<Metadata> {
  try {
    const payload = await getPayload({ config })
    const page = await payload.findGlobal({ slug: 'page-cours', depth: 0 })
    if (page.published) {
      return pageMeta(clean(page.seoTitle) || clean(page.title) || 'Cours de mosaïque', clean(page.seoDescription) || clean(page.subtitle) || 'Cours de mosaïque à l’atelier UNICA.')
    }
  } catch {
    // La page reste descriptible sans la base.
  }
  return pageMeta('Cours de mosaïque', 'Page en préparation. Aucun horaire ni tarif n’est publié.')
}

export default async function MosaicLessonsPage() {
  let page: PageCours | null = null
  try {
    const payload = await getPayload({ config })
    page = await payload.findGlobal({ slug: 'page-cours', depth: 1 })
  } catch {
    page = null
  }
  const published = page?.published === true
  const title = plainTitle(clean(page?.title) || 'Cours de mosaïque')
  const photo = fileOf(page?.photo)
  const video = fileOf(page?.video)
  const gallery = Array.isArray(page?.gallery) ? page.gallery.map(fileOf).filter((item): item is MediaFile => Boolean(item?.url)) : []
  const blocks = published ? [
    ['Présentation', clean(page?.presentation)],
    ['Informations pratiques', clean(page?.practicalInfo)],
    ['Tarifs', clean(page?.prices)],
    ['Horaires', clean(page?.schedule)],
    ['Inscription', clean(page?.registration)],
  ].filter(([, text]) => text) : []
  const actionLabel = published ? clean(page?.actionLabel) : ''
  const actionHref = published ? clean(page?.actionHref) : ''

  return (
    <article className="section wrap lesson-page">
      <p className="eyebrow">{published ? 'COURS' : 'EN PRÉPARATION'}</p>
      <h1>{title.includes(' ') ? <>{title.split(' ').slice(0, -1).join(' ')} <em>{title.split(' ').slice(-1)}</em></> : title}</h1>
      {published && clean(page?.subtitle) ? <p className="lead">{clean(page?.subtitle)}</p> : null}
      {published && clean(page?.description) ? <p>{clean(page?.description)}</p> : null}
      {!published && <p className="lead">Le contenu de cette page sera ajouté par l’atelier. Aucun horaire, aucun tarif et aucune modalité ne sont affichés.</p>}
      {published && photo?.url ? <img src={photo.url} alt={photo.alt || ''} /> : null}
      {published && video?.url ? (
        <video controls playsInline preload="none" aria-label={video.alt || 'Vidéo du cours'}>
          <source src={video.url} type="video/mp4" />
        </video>
      ) : null}
      {published && gallery.length > 0 ? (
        <div className="lesson-grid">
          {gallery.map((item) => <img key={item.url} src={item.url || ''} alt={item.alt || ''} />)}
        </div>
      ) : null}
      {blocks.length > 0 ? (
        <div className="lesson-grid">
          {blocks.map(([heading, text]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{text}</p>
            </section>
          ))}
        </div>
      ) : null}
      {actionLabel && actionHref ? (
        <SiteLink className="button" href={actionHref}>
          {actionLabel} <span aria-hidden="true"><ArrowNorthEast /></span>
        </SiteLink>
      ) : null}
    </article>
  )
}
