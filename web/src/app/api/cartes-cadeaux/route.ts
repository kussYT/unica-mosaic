import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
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
    const result = await startGiftCardCheckout(payload, purchase, { origin: siteUrl(request.url) })
    return NextResponse.json({ url: result.url })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Le paiement n’a pas pu commencer.'
    console.error('cartes-cadeaux', error)
    const status = message.includes('pas encore ouvert') || message.includes('indisponible') ? 503 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
