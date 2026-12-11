import type { Metadata } from 'next'
import { getPayload } from 'payload'

import config from '@payload-config'
import { SiteLink } from '@/components/SiteLink'
import { canCancelBooking } from '@/lib/booking-cancel'
import { pageMeta } from '@/lib/meta'
import { expireCheckoutReservation } from '@/lib/stripe-fulfillment'
import { getStripe, stripeConfigured } from '@/lib/stripe'
import '@/styles/booking.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Paiement annulé',
  'Vous avez quitté Stripe Checkout avant la fin du paiement.',
)

type Args = { searchParams: Promise<{ reservation?: string; token?: string }> }

export default async function ReservationCancelPage({ searchParams }: Args) {
  const { reservation: reservationId, token } = await searchParams

  if (typeof reservationId === 'string' && stripeConfigured() && canCancelBooking(reservationId, token, process.env.PAYLOAD_SECRET || '')) {
    try {
      const payload = await getPayload({ config })
      const doc = await payload.findByID({
        collection: 'reservations',
        id: reservationId,
        depth: 0,
        overrideAccess: true,
      })
      if (doc?.stripeCheckoutSessionId && doc.status === 'held') {
        const stripe = getStripe()
        const checkout = await stripe.checkout.sessions.retrieve(doc.stripeCheckoutSessionId)
        const closed = checkout.status === 'open' ? await stripe.checkout.sessions.expire(checkout.id) : checkout
        if (closed.status === 'expired' || closed.payment_status === 'paid') {
          await expireCheckoutReservation(payload, closed)
        }
      }
    } catch (error) {
      console.error('Annulation checkout', error)
    }
  }

  return (
    <section className="section wrap booking-page">
      <p className="eyebrow">RÉSERVATION</p>
      <h1>Paiement non finalisé</h1>
      <p>
        Si le paiement a été interrompu, les places redeviennent disponibles dès que la session de paiement expire.
      </p>
      <p>
        <SiteLink className="button" href="/#calendrier">
          Choisir une autre date
        </SiteLink>
      </p>
    </section>
  )
}
