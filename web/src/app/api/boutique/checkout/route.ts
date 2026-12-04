import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { KitOrderError, startKitCheckout } from '@/lib/kit-order'
import { stripeConfigured, stripeKitCheckoutConfigured, stripeLiveKeyRejected } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const windowMs = 60_000
let windowStart = 0
let attempts = 0

export async function POST(request: Request) {
  if (stripeLiveKeyRejected()) {
    return NextResponse.json({ error: 'Les clés Stripe live sont interdites.' }, { status: 503 })
  }
  if (!stripeConfigured()) {
    return NextResponse.json(
      { error: 'Le paiement en ligne n’est pas encore configuré (clé Stripe manquante).' },
      { status: 503 },
    )
  }
  if (!stripeKitCheckoutConfigured()) {
    return NextResponse.json(
      { error: 'Le paiement du kit n’est pas encore ouvert : le webhook des kits manque.' },
      { status: 503 },
    )
  }
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const now = Date.now()
  if (now - windowStart >= windowMs) {
    windowStart = now
    attempts = 0
  }
  if (attempts >= 8) {
    return NextResponse.json({ error: 'Réessayez dans une minute.' }, { status: 429 })
  }
  attempts += 1

  let body: {
    productId?: unknown
    quantity?: unknown
    firstName?: unknown
    lastName?: unknown
    email?: unknown
    phone?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  try {
    const payload = await getPayload({ config })
    const result = await startKitCheckout(payload, body)
    return NextResponse.json({ url: result.url, orderId: result.orderId, amountCents: result.amountCents })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'La commande ne peut pas être ouverte.'
    const status = error instanceof KitOrderError ? error.status : 400
    console.error('boutique checkout', error)
    return NextResponse.json({ error: message }, { status })
  }
}
