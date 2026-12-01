import type { CalendarSession } from '@/lib/calendar'
import { parisTime } from '@/lib/calendar'
import { Photo } from './Photo'

export function canBookSession(session: Pick<CalendarSession, 'priceCents' | 'depositCents' | 'remainingSeats' | 'state'>) {
  return session.state === 'scheduled' && (session.remainingSeats ?? 0) > 0 &&
    (session.priceCents ?? 0) > 0 && session.depositCents != null
}

export function reservationLink(session: CalendarSession, checkoutAvailable: boolean) {
  if (checkoutAvailable && canBookSession(session)) {
    const payment = session.depositCents === 0 ? '&payment=full' : ''
    return { href: `/reserver/?session=${session.id}${payment}`, label: 'Réserver' }
  }
  if (session.state !== 'scheduled' || session.remainingSeats === 0) return null
  const query = new URLSearchParams({ atelier: session.workshopTitle, date: session.startsAt })
  return { href: `/contact/?${query}#formulaire`, label: 'Demander une réservation' }
}

export function ActivityCard({ session, checkoutAvailable, day }: {
  session: CalendarSession
  checkoutAvailable: boolean
  day?: string
}) {
  const reserve = reservationLink(session, checkoutAvailable)
  return (
    <article className="activity-card">
      <div className="activity-photo">
        {session.imageUrl ? <img src={session.imageUrl} alt={session.alt} loading="lazy" />
          : <Photo name={session.image ?? 'atelier-mains'} alt={session.image ? session.alt : ''}
              sizes="(max-width: 760px) 25vw, 170px" />}
      </div>
      <div className="activity-copy">
        <p className="activity-time">
          {day && <><time dateTime={session.startsAt}>{day}</time>{' · '}</>}
          <time dateTime={session.startsAt}>{parisTime(session.startsAt)}</time>
          {' – '}<time dateTime={session.endsAt}>{parisTime(session.endsAt)}</time>
        </p>
        <h3>{session.workshopTitle}</h3>
        {session.summary && <p className="activity-summary">{session.summary}</p>}
        <div className="activity-actions">
          <a className="activity-more" href={`/ateliers/${session.workshopSlug}/#date-${session.id}`}>Voir plus</a>
          {reserve ? <a className="activity-book" href={reserve.href}>{reserve.label}</a>
            : session.state === 'full' && <strong>Complet</strong>}
        </div>
      </div>
    </article>
  )
}
