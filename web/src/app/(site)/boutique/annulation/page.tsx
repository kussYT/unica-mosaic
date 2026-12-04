import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'

import config from '@payload-config'
import { abandonKitCheckout } from '@/lib/kit-order'
import { pageMeta } from '@/lib/meta'
import { stripeConfigured } from '@/lib/stripe'
import '@/styles/shop.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Paiement non terminé',
  'Le paiement du kit n’a pas été confirmé.',
)

type Args = { searchParams: Promise<{ order?: string }> }

export default async function KitCancelPage({ searchParams }: Args) {
  const { order } = await searchParams
  const orderId = Number(order)
  let state: 'paid' | 'failed' | 'unknown' = 'unknown'
  if (Number.isInteger(orderId) && orderId > 0 && stripeConfigured()) {
    try {
      const payload = await getPayload({ config })
      const result = await abandonKitCheckout(payload, orderId)
      state = result === 'paid' ? 'paid' : 'failed'
    } catch (error) {
      console.error('annulation kit', error)
    }
  }

  return (
    <section className="wrap shop-page">
      <p className="eyebrow">MOSAIC KIDS</p>
      <h1>{state === 'paid' ? 'Paiement déjà reçu' : 'Paiement non terminé'}</h1>
      {state === 'paid' ? (
        <p>Ce paiement est déjà enregistré. Ne payez pas une seconde fois. Le récapitulatif se trouve sur la page de retour Stripe.</p>
      ) : (
        <p>Aucun paiement n’est confirmé. La commande n’est pas acceptée et le stock n’a pas été modifié. La remise reste à confirmer avec l’atelier, sans montant de livraison.</p>
      )}
      <p><Link className="button" href="/boutique/">Retour à la boutique</Link></p>
    </section>
  )
}
