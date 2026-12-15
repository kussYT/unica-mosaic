import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { SiteLink } from '@/components/SiteLink'
import { abandonGiftCardCheckout, readGiftShop } from '@/lib/gift-cards'
import { pageMeta } from '@/lib/meta'
import '@/styles/gift-cards.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Paiement non terminé',
  'Le paiement de la carte cadeau n’a pas été confirmé.',
)

type Args = { searchParams: Promise<{ session_id?: string }> }

export default async function GiftCardCancelPage({ searchParams }: Args) {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) notFound()
  const payload = await getPayload({ config })
  const shop = await readGiftShop(payload)
  if (!shop.enabled) notFound()
  const { session_id: sessionId } = await searchParams
  const state = sessionId ? await abandonGiftCardCheckout(payload, sessionId) : 'unknown'

  return (
    <article className="wrap gift-page">
      <p className="eyebrow">Cartes cadeaux</p>
      <h1>{state === 'paid' ? 'Paiement déjà reçu' : 'Paiement non terminé'}</h1>
      {state === 'paid' ? (
        <p>Ce paiement est déjà enregistré. Ne payez pas une seconde fois.</p>
      ) : (
        <p>Aucun paiement n’est confirmé. La carte n’est pas utilisable et aucun montant n’a été débité.</p>
      )}
      <p><SiteLink className="button" href="/cartes-cadeaux/">Retour aux cartes cadeaux</SiteLink></p>
    </article>
  )
}
