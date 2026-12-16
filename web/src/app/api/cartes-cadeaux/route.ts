import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { getPublicWorkshops } from '@/lib/catalogue'
import { normalizePurchase, readGiftShop, startGiftCardCheckout } from '@/lib/gift-cards'
import { siteUrl } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const purchase = normalizePurchase(body)
  if (!purchase) {
    return NextResponse.json({ error: 'Complétez le visuel, l’offre et l’e-mail de livraison.' }, { status: 400 })
  }

  try {
    const payload = await getPayload({ config })
    const shop = await readGiftShop(payload)
    if (!shop.enabled) {
      return NextResponse.json({ error: 'La vente des cartes cadeaux n’est pas ouverte.' }, { status: 404 })
    }
    if (purchase.kind === 'amount' && (purchase.amountCents == null || purchase.amountCents < shop.minimumCents)) {
      return NextResponse.json({ error: `Le montant minimum est ${shop.minimumCents / 100} €.` }, { status: 400 })
    }
    if (purchase.kind === 'workshop') {
      const workshops = await getPublicWorkshops()
      const match = workshops.find((workshop) => workshop.slug === purchase.workshopSlug && (workshop.priceCents ?? 0) > 0)
      if (!match || match.priceCents == null) {
        return NextResponse.json({ error: 'Cet atelier n’est pas proposé en carte cadeau.' }, { status: 400 })
      }
      purchase.amountCents = match.priceCents
    }
    const result = await startGiftCardCheckout(payload, purchase, { origin: siteUrl(request.url) })
    return NextResponse.json({ url: result.url })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Le paiement n’a pas pu commencer.'
    console.error('cartes-cadeaux', error)
    const status = message.includes('pas encore ouvert') || message.includes('indisponible') ? 503 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
