import type { CSSProperties } from 'react'
import type { CalendarSession } from '@/lib/calendar'
import { toneColors } from '@/lib/card-tones'
import { parisTime, seatsLabel } from '@/lib/calendar'
import { bookingContactLink } from '@/lib/booking-pricing'
import { coverStyle } from '@/lib/cover-style'
import { WithEmoji } from './WithEmoji'
import { ActivityStill } from './ActivityStill'
import { SiteLink } from './SiteLink'

export function canBookSession(session: Pick<CalendarSession, 'priceCents' | 'depositCents' | 'remainingSeats' | 'state'>) {
  const price = session.priceCents ?? 0
  const deposit = session.depositCents ?? -1
  return session.state === 'scheduled' && (session.remainingSeats ?? 0) > 0 &&
    Number.isSafeInteger(price) && price > 0 && Number.isSafeInteger(deposit) && deposit >= 0 && deposit <= price
}

export function reservationLink(session: CalendarSession) {
  if (canBookSession(session)) {
    return { href: `/reserver/?session=${session.id}`, label: 'Réserver' }
  }
  if (session.state !== 'scheduled' || session.remainingSeats === 0) return null
  return { href: bookingContactLink(session.workshopTitle, session.startsAt), label: 'Contacter l’atelier' }
}

export function ActivityCard({ session, day, showBanner = true }: {
  session: CalendarSession
  day?: string
  showBanner?: boolean
}) {
  const soldOut = session.state === 'full' || session.remainingSeats === 0
  const reserve = soldOut ? null : reservationLink(session)
  const colors = toneColors(session.tone)
  return (
    <article
      className={`activity-card${soldOut ? ' is-sold-out' : ''}`}
      style={{ '--tone-bg': colors.bg, '--tone-fg': colors.fg } as CSSProperties}
    >
      <div className="activity-photo">
        <ActivityStill
          key={session.imageUrl || session.image || 'atelier-mains'}
          src={session.imageUrl || `/images/${session.image || 'atelier-mains'}-960.webp`}
          alt={session.alt}
          style={coverStyle(session.coverX, session.coverY, session.coverZoom)}
        />
        {showBanner && soldOut ? <p className="sold-out-banner" aria-hidden="true"><span>SOLD OUT</span></p> : null}
      </div>
      <div className="activity-copy">
        <p className="activity-time">
          {day && <><time dateTime={session.startsAt}>{day}</time>{' · '}</>}
          <time dateTime={session.startsAt}>{parisTime(session.startsAt)}</time>
          {' – '}<time dateTime={session.endsAt}>{parisTime(session.endsAt)}</time>
        </p>
        <h3><WithEmoji text={session.workshopTitle} /></h3>
        {session.summary && <p className="activity-summary"><WithEmoji text={session.summary} /></p>}
        <div className="activity-actions">
          <SiteLink className="activity-more" href={`/ateliers/${session.workshopSlug}/#date-${session.id}`}>Voir plus</SiteLink>
          {reserve ? <SiteLink className="activity-book" href={reserve.href}>{reserve.label}</SiteLink>
            : <strong>{seatsLabel(session.remainingSeats, session.state, { seats: session.seatsMessage, full: session.fullMessage })}</strong>}
        </div>
      </div>
    </article>
  )
}
