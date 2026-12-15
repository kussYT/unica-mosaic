import { formatDuration, formatEuros, priceUnitSuffix } from '@/lib/calendar'
import { coverStyle } from '@/lib/cover-style'

import { WithEmoji } from './WithEmoji'
import { ArrowNorthEast } from './Icons'
import { Photo } from './Photo'
import { SiteLink } from './SiteLink'
import { PhotoCarousel } from './PhotoCarousel'

type CardWorkshop = {
  slug: string
  name: string
  label: string
  alt: string
  tone: string
  image: string | null
  imageUrl?: string | null
  coverX?: number
  coverY?: number
  coverZoom?: number
  homeDisplay?: 'image' | 'carousel'
  photos?: { url: string; alt: string; x?: number; y?: number; zoom?: number }[]
  priceCents?: number | null
  priceUnit?: 'person' | 'duo' | null
  durationMinutes?: number | null
  soldOut?: boolean
}

const rotatingImages: Record<string, string[]> = {
  'recolle-toi-meuf': ['atelier-partage', 'recolle', 'atelier-table'],
  'pixel-kids': ['pixel-kids', 'atelier-table', 'atelier-mains'],
  'ma-croix-mes-couleurs': ['croix', 'atelier-mains', 'atelier-table'],
  'numero-de-maison': ['atelier-mains', 'atelier-table', 'boutique'],
}

export function WorkshopCard({
  workshop, index = 0, rotating = false, showDetails = false,
}: { workshop: CardWorkshop; index?: number; rotating?: boolean; showDetails?: boolean }) {
  const carousel = rotating && workshop.homeDisplay !== 'image' ? rotatingImages[workshop.slug] : null
  const gallery = workshop.homeDisplay === 'carousel' ? (workshop.photos ?? []).filter((photo) => photo.url) : []
  const details = showDetails
    ? [workshop.priceCents != null ? `${formatEuros(workshop.priceCents)} ${priceUnitSuffix(workshop.priceUnit)}` : '', workshop.durationMinutes ? formatDuration(workshop.durationMinutes) : ''].filter(Boolean)
    : []
  return (
    <SiteLink className={`workshop-card tone-${workshop.tone}`} href={`/ateliers/${workshop.slug}/`}>
      <div className="card-photo">
        {gallery.length > 1 ? (
          <PhotoCarousel
            names={[]}
            photos={gallery.map((photo) => ({ url: photo.url, alt: photo.alt, x: photo.x, y: photo.y, zoom: photo.zoom }))}
            alt={workshop.alt}
          />
        ) : workshop.imageUrl ? (
          <img src={workshop.imageUrl} alt={workshop.alt} style={coverStyle(workshop.coverX ?? 50, workshop.coverY ?? 50, workshop.coverZoom ?? 1)} />
        ) : carousel ? (
          <PhotoCarousel
            names={carousel}
            alt={workshop.alt}
            sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 25vw"
            intervalMs={5800 + index * 850}
            startDelayMs={1200 + index * 1300}
          />
        ) : workshop.image ? (
          <Photo name={workshop.image} alt={workshop.alt} sizes="(max-width: 700px) 90vw, (max-width: 1000px) 45vw, 25vw" />
        ) : null}
        {workshop.soldOut ? <p className="sold-out-banner" aria-hidden="true"><span>SOLD OUT</span></p> : null}
      </div>
      <div className="card-copy">
        <span className="eyebrow">{workshop.label}</span>
        <div className="card-title">
          <h3>
            {workshop.name === 'Ma croix, mes couleurs' ? (
              <>
                Ma croix,
                <br />
                mes couleurs
              </>
            ) : (
              <WithEmoji text={workshop.name} />
            )}
          </h3>
          <span className="circle-arrow" aria-hidden="true"><ArrowNorthEast /></span>
        </div>
        {details.length > 0 && <p className="workshop-card-details">{details.join(' · ')}</p>}
      </div>
    </SiteLink>
  )
}
