import type { Metadata } from 'next'
import { getPayload } from 'payload'

import config from '@payload-config'
import { SiteLink } from '@/components/SiteLink'
import { formatEuros } from '@/lib/calendar'
import { pageMeta } from '@/lib/meta'
import { confirmPaidReservation, findReservationByCheckout } from '@/lib/stripe-fulfillment'
import { getStripe, stripeConfigured } from '@/lib/stripe'
import '@/styles/booking.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Confirmation de réservation',
  'Résultat de votre paiement pour un atelier UNICA.',
)

type Args = { searchParams: Promise<{ session_id?: string }> }

function customerMailNotice(note: string | null | undefined) {
  if (!note) return null
  if (note.includes('E-mail client non envoyé')) return 'L’e-mail de confirmation n’a pas pu être envoyé.'
  if (note.includes('E-mail client envoyé.')) {
    return 'Un e-mail de confirmation a été envoyé à l’adresse indiquée lors de la réservation.'
  }
  return null
}

export default async function ReservationReturnPage({ searchParams }: Args) {
  const { session_id: checkoutId } = await searchParams

  if (!checkoutId || !stripeConfigured()) {
    return (
      <section className="section wrap booking-page">
        <h1>Paiement en cours de vérification</h1>
        <p>
          Nous n’avons pas pu relier cette page à un paiement Stripe. Si vous avez réglé, la confirmation arrivera
          dès réception du webhook — ne payez pas une seconde fois.
        </p>
      </section>
    )
  }

  const stripe = getStripe()
  const checkout = await stripe.checkout.sessions.retrieve(checkoutId)
  const payload = await getPayload({ config })

  // La page de retour n’est qu’un miroir : la confirmation officielle passe par le webhook.
  // On tente une réconciliation défensive si le webhook n’est pas encore arrivé.
  if (checkout.payment_status === 'paid') {
    await confirmPaidReservation(payload, checkout).catch(() => null)
  }

  const reservation = await findReservationByCheckout(payload, checkout)
  const paid = typeof reservation?.paidCents === 'number' ? reservation.paidCents : 0
  const balance = typeof reservation?.balanceCents === 'number' ? reservation.balanceCents : 0
  const confirmedReservation =
    reservation && reservation.status === 'confirmed' && reservation.paymentStatus === 'paid' ? reservation : null
  const exception = reservation?.paymentStatus === 'exception'
  const mailNotice = confirmedReservation ? customerMailNotice(confirmedReservation.adminNote) : null

  return (
    <section className="section wrap booking-page">
      <p className="eyebrow">RÉSERVATION</p>
      <h1>{confirmedReservation ? 'Merci' : exception ? 'Paiement à vérifier' : 'Paiement non confirmé'}</h1>
      {confirmedReservation ? (
        <>
          <p>Votre réservation est enregistrée.</p>
          {mailNotice ? <p>{mailNotice}</p> : null}
          <ul className="booking-result">
            <li>Référence interne : {confirmedReservation.id}</li>
            <li>Montant réglé en ligne : {formatEuros(paid)}</li>
            <li>
              {balance > 0 ? `Solde à régler sur place : ${formatEuros(balance)}` : 'Aucun solde sur place'}
            </li>
          </ul>
        </>
      ) : exception ? (
        <p>
          Nous n’avons pas pu confirmer votre place. Ce paiement n’est pas validé, et l’argent n’est pas marqué comme
          encaissé. Ne payez pas une seconde fois : l’atelier vérifie cette tentative.
        </p>
      ) : (
        <p>
          Le paiement n’est pas encore confirmé côté atelier. Si vous avez finalisé Stripe, patientez quelques
          instants — la confirmation repose sur le webhook, pas uniquement sur cette page.
        </p>
      )}
      <p>
        <SiteLink className="button" href="/#calendrier">
          Retour au calendrier
        </SiteLink>
      </p>
    </section>
  )
}
