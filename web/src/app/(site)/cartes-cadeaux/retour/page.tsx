import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { SiteLink } from '@/components/SiteLink'
import { readGiftShop } from '@/lib/gift-cards'
import { pageMeta } from '@/lib/meta'
import '@/styles/gift-cards.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Paiement de la carte',
  'Le paiement d’une carte cadeau UNICA est en cours de vérification.',
)

export default async function GiftCardReturnPage() {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) notFound()
  const payload = await getPayload({ config })
  const shop = await readGiftShop(payload)
  if (!shop.enabled) notFound()

  return (
    <article className="wrap gift-page">
      <p className="eyebrow">Cartes cadeaux</p>
      <h1>Paiement en cours de vérification</h1>
      <p>
        La carte n’est utilisable qu’après confirmation du paiement. Si le règlement est passé, l’e-mail de livraison partira à ce moment-là. Ne payez pas une seconde fois.
      </p>
      <p><SiteLink className="button" href="/cartes-cadeaux/">Retour aux cartes cadeaux</SiteLink></p>
    </article>
  )
}
