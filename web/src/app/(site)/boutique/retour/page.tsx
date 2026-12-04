import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'

import config from '@payload-config'
import { formatEuros } from '@/lib/calendar'
import {
  applyPaidKitCheckout,
  exceptionSentence,
  kitMailSentence,
  KIT_HANDOVER,
  presentKitOrder,
} from '@/lib/kit-order'
import { pageMeta } from '@/lib/meta'
import { getStripe, stripeConfigured, stripeLiveKeyRejected } from '@/lib/stripe'
import '@/styles/shop.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Commande de kit',
  'Résultat du paiement d’un kit Mosaic Kids.',
)

type Args = { searchParams: Promise<{ session_id?: string }> }

export default async function KitReturnPage({ searchParams }: Args) {
  const { session_id: checkoutId } = await searchParams
  if (!checkoutId || !stripeConfigured() || stripeLiveKeyRejected()) {
    return (
      <section className="wrap shop-page">
        <h1>Paiement non confirmé</h1>
        <p>Cette page ne confirme pas une commande. Le stock n’est diminué qu’après un paiement Stripe réussi.</p>
        <p><Link className="button" href="/boutique/">Retour à la boutique</Link></p>
      </section>
    )
  }

  try {
    const checkout = await getStripe().checkout.sessions.retrieve(checkoutId)
    if (checkout.metadata?.kind !== 'mosaic-kit') {
      return (
        <section className="wrap shop-page">
          <h1>Paiement non confirmé</h1>
          <p>Ce retour ne correspond pas à une commande de kit.</p>
        </section>
      )
    }

    const payload = await getPayload({ config })
    const orderId = Number(checkout.metadata.orderId)
    const view =
      checkout.payment_status === 'paid'
        ? await applyPaidKitCheckout(payload, checkout)
        : Number.isInteger(orderId)
          ? await presentKitOrder(payload, orderId)
          : null

    if (!view) {
      return (
        <section className="wrap shop-page">
          <h1>Commande introuvable</h1>
          <p>Stripe a renvoyé cette session, mais aucune commande de kit ne lui correspond. Ne payez pas une seconde fois.</p>
        </section>
      )
    }

    const paid = view.paymentStatus === 'paid'
    const exception = view.paymentStatus === 'exception'
    return (
      <section className="wrap shop-page">
        <p className="eyebrow">MOSAIC KIDS</p>
        <h1>{paid ? 'Paiement reçu' : exception ? 'Paiement à vérifier' : 'Paiement non confirmé'}</h1>
        {paid ? (
          <p>
            La commande de {view.quantity} × {view.kitTitle} pour {view.firstName} {view.lastName} est acceptée.
            Montant payé : {formatEuros(view.amountCents)}. {KIT_HANDOVER}
          </p>
        ) : exception ? (
          <p>{exceptionSentence(view.exceptionReason)} Ne payez pas une seconde fois.</p>
        ) : (
          <p>Le paiement n’est pas encore reçu. Aucune commande n’est acceptée et le stock n’a pas été modifié.</p>
        )}
        <ul className="shop-order-summary">
          <li>Kit : {view.kitTitle}</li>
          <li>Quantité : {view.quantity}</li>
          <li>Montant : {formatEuros(view.amountCents)}</li>
          <li>{KIT_HANDOVER}</li>
          {paid ? <li>{kitMailSentence(view.mail)}</li> : null}
        </ul>
        {view.kitSlug ? <p><Link className="text-link" href={`/boutique/${view.kitSlug}/`}>Retour au kit</Link></p> : null}
      </section>
    )
  } catch (error) {
    console.error('retour kit', error)
    return (
      <section className="wrap shop-page">
        <h1>Paiement non confirmé</h1>
        <p>Le paiement n’a pas pu être vérifié. S’il a abouti, ne le recommencez pas : l’atelier le verra à réception du webhook.</p>
      </section>
    )
  }
}
