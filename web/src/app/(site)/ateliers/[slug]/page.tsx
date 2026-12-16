import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { arrivalNoticeForWorkshop, getArrivalCopy } from '@/lib/arrival'
import { canBookSession, reservationLink } from '@/components/ActivityCard'
import { SessionPicker } from '@/components/SessionPicker'
import { ArrowLeft, ArrowNorthEast } from '@/components/Icons'
import { appliedCover, coverStyle } from '@/lib/cover-style'
import { WithEmoji } from '@/components/WithEmoji'
import { Photo } from '@/components/Photo'
import { SiteLink } from '@/components/SiteLink'
import { ScrollVideo } from '@/components/ScrollVideo'
import { stripeCheckoutConfigured } from '@/lib/stripe'
import { workshopFacts } from '@/data/site'
import { formatDuration, formatEuros, priceUnitSuffix } from '@/lib/calendar'
import { getPublicWorkshops, getCalendarSessions } from '@/lib/catalogue'
import { pageMeta } from '@/lib/meta'
import '@/styles/agenda.css'

type Args = { params: Promise<{ slug: string }> }

const workshopVideos: Record<string, { src: string; poster: string; label: string }> = {
  'recolle-toi-meuf': {
    src: '/workshop-videos/workshop-recolle-web.mp4',
    poster: '/workshop-videos/workshop-recolle-poster.webp',
    label: 'Un aperçu vidéo d’un atelier adulte UNICA.',
  },
  'pixel-kids': {
    src: '/workshop-videos/workshop-pixel-kids-web.mp4',
    poster: '/workshop-videos/workshop-pixel-kids-poster.webp',
    label: 'Un aperçu vidéo de l’atelier Pixel Kids.',
  },
  'ma-croix-mes-couleurs': {
    src: '/workshop-videos/workshop-gesture-web.mp4',
    poster: '/images/croix-960.webp',
    label: 'Les gestes de création pendant un atelier UNICA.',
  },
  'numero-de-maison': {
    src: '/workshop-videos/workshop-gesture-web.mp4',
    poster: '/workshop-videos/workshop-gesture-poster.webp',
    label: 'Les gestes de création pendant un atelier UNICA.',
  },
}

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug } = await params
  const workshop = (await getPublicWorkshops()).find((item) => item.slug === slug)
  if (!workshop) return {}
  return pageMeta(workshop.name, workshop.intro)
}

export default async function WorkshopPage({ params }: Args) {
  const { slug } = await params
  const workshops = await getPublicWorkshops()
  const workshop = workshops.find((item) => item.slug === slug)
  if (!workshop) notFound()
  const sessions = await getCalendarSessions(slug)
  const arrival = await getArrivalCopy(await getPayload({ config }))
  const price = workshop.priceCents == null ? 'À confirmer' : `${formatEuros(workshop.priceCents)} ${priceUnitSuffix(workshop.priceUnit)}`
  const facts = workshopFacts[slug]
  const minutes = workshop.durationMinutes ?? facts?.durationMinutes
  const duration = minutes == null ? null : formatDuration(minutes)
  const video = workshopVideos[slug]
  const practicalVideo = workshop.practicalMediaKind !== 'image' ? workshop.practicalMediaUrl : null
  const heroVideo = video && video.src !== practicalVideo ? video : null
  const checkoutAvailable = stripeCheckoutConfigured()
  const bookable = sessions.filter(canBookSession)
  const request = sessions.map((session) => reservationLink(session)).find(Boolean)

  return (
    <>
      <div className="wrap breadcrumb">
        <SiteLink href="/ateliers/"><ArrowLeft /> Tous les ateliers</SiteLink>
        <span><WithEmoji text={workshop.name} /></span>
      </div>
      <section className={`workshop-detail wrap tone-${workshop.tone}`}>
        <div className="detail-photo">
          {workshop.imageUrl ? (
            <img src={workshop.imageUrl} alt={workshop.alt} style={coverStyle(workshop.coverX, workshop.coverY, workshop.coverZoom)} />
          ) : heroVideo ? (
            <video controls playsInline preload="none" poster={heroVideo.poster} aria-label={heroVideo.label}>
              <source src={heroVideo.src} type="video/mp4" />
            </video>
          ) : workshop.image ? (
            <Photo name={workshop.image} alt={workshop.alt} eager />
          ) : null}
        </div>
        <div className="detail-copy">
          <p className="eyebrow">{workshop.label}</p>
          <h1><WithEmoji text={workshop.name} /></h1>
          <p className="lead"><WithEmoji text={workshop.intro} /></p>
          {(workshop.priceCents != null || duration) && (
            <p className="workshop-facts">
              {[workshop.priceCents != null ? price : null, duration].filter(Boolean).join(' · ')}
            </p>
          )}
          {facts?.audience && <p className="workshop-audience">{facts.audience}</p>}
          {bookable.length > 0 ? (
            <SiteLink className="button" href={bookable.length === 1 ? reservationLink(bookable[0])?.href ?? '#agenda' : '#agenda'}>
              {bookable.length === 1 ? 'Réserver' : 'Choisir une date et réserver'} <span aria-hidden="true"><ArrowNorthEast /></span>
            </SiteLink>
          ) : request ? (
            <a className="button" href="#agenda">Choisir une date <span aria-hidden="true"><ArrowNorthEast /></span></a>
          ) : (
            <>
              <SiteLink className="button" href={`/contact/?sujet=${encodeURIComponent(workshop.name)}`}>
                Préparer ma demande <span aria-hidden="true"><ArrowNorthEast /></span>
              </SiteLink>
              <p className="quiet-note">
                Ce bouton prépare un message à l’atelier. Il apparaît quand aucune date n’est ouverte à la réservation. Il ne modifie pas la fiche et ne réserve pas de place.
              </p>
            </>
          )}
          {workshop.priceCents == null ? (
            <p className="quiet-note">La réservation en ligne s’ouvre dès que le tarif est confirmé.</p>
          ) : !checkoutAvailable ? (
            <p className="quiet-note">La réservation en ligne est actuellement indisponible.</p>
          ) : null}
        </div>
      </section>
      <section className={`section wrap detail-info${practicalVideo ? '' : ' is-text'}`} id="presentation">
        <div>
          <p className="eyebrow">L’ATELIER EN QUELQUES MOTS</p>
          <h2>
            Un moment à vivre,
            <br />
            <em>une pièce à imaginer</em>
          </h2>
          <p><WithEmoji text={workshop.description} /></p>
        </div>
        {practicalVideo ? <ScrollVideo src={practicalVideo} label={workshop.practicalMediaAlt || `Vidéo de ${workshop.name}`} /> : null}
      </section>
      {workshop.photos.length > 0 && (
        <section className="section wrap workshop-photos" aria-label="Photos de l’atelier">
          <p className="eyebrow">EN IMAGES</p>
          <h2>Les photos de l’atelier</h2>
          <ul>
            {workshop.photos.map((photo) => (
              <li key={photo.url}>
                <a href={photo.url}>
                  <img src={photo.url} alt={photo.alt || workshop.name} style={appliedCover(photo)} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SessionPicker
        sessions={sessions}
        arrivalNotice={arrivalNoticeForWorkshop(arrival.notice, workshop.name)}
        arrivalLeadMinutes={arrival.leadMinutes}
      />
      <section className="section wrap other-workshops">
        <h2>
          Encore un peu <em>curieux ?</em>
        </h2>
        <div>
          {workshops
            .filter((other) => other.slug !== workshop.slug)
            .map((other) => (
              <SiteLink className="text-link" href={`/ateliers/${other.slug}/`} key={other.slug}>
                {other.name} <span aria-hidden="true"><ArrowNorthEast /></span>
              </SiteLink>
            ))}
        </div>
      </section>
    </>
  )
}
