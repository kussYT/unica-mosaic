import Link from 'next/link'

import { formatEuros } from '@/lib/calendar'
import { formatSessionWhen } from '@/lib/catalogue'
import type { Reservation } from '@/payload-types'
import { WithEmoji } from '@/components/WithEmoji'

import { CompleteReservationEmail } from './CompleteReservationEmail'

function paymentLabel(booking: Reservation) {
  if (booking.status === 'cancelled') return { text: 'Annulée', kind: 'muted' }
  if (booking.status === 'expired') return { text: 'Expirée', kind: 'muted' }
  if (booking.paymentStatus === 'exception') return { text: 'À vérifier', kind: 'due' }
  if (booking.paymentStatus === 'pending') return { text: 'Paiement en cours', kind: 'muted' }
  if (booking.paymentStatus === 'failed') return { text: 'Paiement échoué', kind: 'due' }
  const paid = booking.paidCents ?? 0
  const balance = booking.balanceCents ?? Math.max(0, (booking.totalCents ?? 0) - paid)
  if (paid > 0 && balance === 0) return { text: 'Réglé', kind: 'paid' }
  if (paid > 0 || booking.paymentStatus === 'partial') return { text: 'Partiellement réglé', kind: 'due' }
  if (balance > 0) return { text: 'À encaisser', kind: 'due' }
  return { text: booking.status === 'confirmed' ? 'Aucun montant dû' : 'En attente', kind: 'muted' }
}

export function ReservationRows({ reservations, showClient = true }: {
  reservations: Reservation[]
  showClient?: boolean
}) {
  if (!reservations.length) return <p>Aucune réservation enregistrée.</p>
  return (
    <ul className="marie-reservation-list">
      {reservations.map((booking) => {
        const session = typeof booking.session === 'object' ? booking.session : null
        const workshop = typeof session?.workshop === 'object' ? session.workshop : null
        const payment = paymentLabel(booking)
        return (
          <li key={booking.id}>
            <div className="marie-reservation-person">
              {showClient && <Link href={`/admin/clients/${booking.id}/`}>{booking.firstName} {booking.lastName}</Link>}
              <Link className={showClient ? 'marie-reservation-link' : undefined} href={`/admin/collections/reservations/${booking.id}/`}>
                <WithEmoji text={workshop?.title ?? 'Réservation'} /> · {booking.participants} pers.
              </Link>
              {session && <small>{formatSessionWhen(session.startsAt, session.endsAt)}</small>}
              {!booking.email?.trim() && booking.status === 'confirmed' && <CompleteReservationEmail id={booking.id} />}
              {booking.email?.trim() && booking.status === 'confirmed' && booking.customerEmailSent !== true && (
                <small>
                  Confirmation non envoyée.{' '}
                  <Link href={`/admin/collections/reservations/${booking.id}/`}>Renvoyer l’e-mail</Link>
                </small>
              )}
            </div>
            <div className="marie-reservation-payment">
              <span className={`marie-payment marie-payment--${payment.kind}`}>{payment.text}</span>
              {booking.paymentStatus === 'exception'
                ? <small>Montant non marqué comme encaissé</small>
                : <small>{formatEuros(booking.paidCents ?? 0)} payé · {formatEuros(booking.balanceCents ?? Math.max(0, (booking.totalCents ?? 0) - (booking.paidCents ?? 0)))} restant</small>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
