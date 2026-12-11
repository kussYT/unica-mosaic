import { ActivityCard, reservationLink } from '@/components/ActivityCard'
import { SiteLink } from '@/components/SiteLink'
import { formatEuros, seatsLabel } from '@/lib/calendar'
import type { CalendarSession } from '@/lib/calendar'
import { formatSessionWhen } from '@/lib/catalogue'

export function Agenda({ sessions, detail = false, showDeposit = false }: { sessions: CalendarSession[]; detail?: boolean; showDeposit?: boolean }) {
  const dayFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <section className="section wrap agenda" id="agenda" aria-label="Prochaines sessions">
      <div className="section-heading">
        <div>
          <p className="eyebrow">LES PROCHAINES DATES</p>
          <h2>{detail ? 'Choisir une date' : 'L’agenda de l’atelier'}</h2>
        </div>
      </div>
      {sessions.length === 0 ? (
        <p className="quiet-note">Aucune session n’est programmée pour le moment. Les dates confirmées apparaîtront ici.</p>
      ) : detail ? (
        <ol className="agenda-list agenda-details">
          {sessions.map((session) => {
            const reserve = reservationLink(session)
            return (
              <li key={session.id} id={`date-${session.id}`} className={session.state === 'full' || session.remainingSeats === 0 ? 'is-sold-out' : undefined}>
                {(session.state === 'full' || session.remainingSeats === 0) ? <p className="sold-out-banner" aria-hidden="true"><span>SOLD OUT</span></p> : null}
                <h3><time dateTime={session.startsAt}>{formatSessionWhen(session.startsAt, session.endsAt)}</time></h3>
                {session.place && <p>{session.place}</p>}
                <p>{[
                  session.priceCents == null ? null : formatEuros(session.priceCents),
                  showDeposit && session.depositCents ? `Acompte ${formatEuros(session.depositCents)}` : null,
                  seatsLabel(session.remainingSeats, session.state, { seats: session.seatsMessage, full: session.fullMessage }),
                ].filter(Boolean).join(' · ')}</p>
                {reserve && <SiteLink className="button button-small" href={reserve.href}>{reserve.label}</SiteLink>}
              </li>
            )
          })}
        </ol>
      ) : (
        <ol className="agenda-list agenda-activities">
          {sessions.map((session) => (
            <li key={session.id}>
              <ActivityCard session={session} day={dayFormat.format(new Date(session.startsAt))} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
