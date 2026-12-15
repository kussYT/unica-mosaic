import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { GiftCardShop } from '@/components/GiftCardShop'
import { getPublicWorkshops } from '@/lib/catalogue'
import { readGiftShop } from '@/lib/gift-cards'
import { pageMeta } from '@/lib/meta'
import '@/styles/gift-cards.css'

export const dynamic = 'force-dynamic'

export const metadata = pageMeta(
  'Cartes cadeaux',
  'Offrir une carte cadeau UNICA : un atelier ou un montant, avec le visuel Kids ou Adultes.',
)

export default async function GiftCardsPage() {
  if (!process.env.PAYLOAD_SECRET || !process.env.DATABASE_URL) notFound()
  const payload = await getPayload({ config })
  const shop = await readGiftShop(payload)
  if (!shop.enabled) notFound()
  const published = await getPublicWorkshops()
  const workshops = published.flatMap((workshop) => (
    workshop.priceCents && workshop.priceCents > 0
      ? [{ slug: workshop.slug, name: workshop.name, priceCents: workshop.priceCents }]
      : []
  ))

  return (
    <article className="wrap gift-page">
      <p className="eyebrow"><span className="gift-tile" aria-hidden="true" />Cartes cadeaux</p>
      <h1>Offrir <em>un moment</em> à l’atelier</h1>
      <p className="gift-lead">
        Choisissez le visuel Kids ou Adultes, puis un atelier ou un montant. Le message reste avec l’envoi : il n’est pas imprimé sur la carte.
      </p>
      <GiftCardShop
        amountsCents={shop.amountsCents}
        workshops={workshops}
        validity={shop.validity}
        howToUse={shop.howToUse}
      />
    </article>
  )
}
