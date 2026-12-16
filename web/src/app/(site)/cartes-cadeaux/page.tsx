import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { GiftCardShop } from '@/components/GiftCardShop'
import { getPublicWorkshops } from '@/lib/catalogue'
import { readGiftShop } from '@/lib/gift-cards'
import { giftPreviewActive } from '@/lib/gift-preview'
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
  const [shop, preview] = await Promise.all([readGiftShop(payload), giftPreviewActive()])
  if (!shop.enabled && !preview) notFound()
  const published = await getPublicWorkshops()
  const workshops = published.flatMap((workshop) => (
    workshop.priceCents && workshop.priceCents > 0
      ? [{ slug: workshop.slug, name: workshop.name, priceCents: workshop.priceCents }]
      : []
  ))

  return (
    <article className="wrap gift-page">
      <p className="eyebrow"><span className="gift-tile" aria-hidden="true" />Cartes cadeaux</p>
      <h1>Offrez un moment de créativité.</h1>
      <p className="gift-lead">
        Le visuel Kids ou Adultes, puis un atelier du catalogue ou un montant libre. L’achat n’occupe aucune place. Le mot voyage avec l’e-mail, pas sur la carte. Rien n’est encaissé avant la confirmation du paiement.
      </p>
      <GiftCardShop
        amountsCents={shop.amountsCents}
        minimumCents={shop.minimumCents}
        workshops={workshops}
        validity={shop.validity}
        validityMonths={shop.validityMonths}
        howToUse={shop.howToUse}
      />
    </article>
  )
}
