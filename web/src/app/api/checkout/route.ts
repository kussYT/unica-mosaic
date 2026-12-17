import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { createCheckoutBooking, type PaymentChoice } from '@/lib/booking'
import { siteUrl, stripeCheckoutConfigured, stripeLiveKeyRejected } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Body = {
  sessionId?: number | string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  participants?: number
  paymentChoice?: PaymentChoice
  giftCode?: string
  childFirstNames?: unknown
}

export async function POST(request: Request) {
  if (stripeLiveKeyRejected()) {
    return NextResponse.json(
      { error: 'Clé Stripe live refusée. Elle n’est acceptée que si NODE_ENV=production et STRIPE_ALLOW_LIVE=true.' },
      { status: 503 },
    )
  }

  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const participants = Number(body.participants)
  const paymentChoice = body.paymentChoice === 'full' ? 'full' : body.paymentChoice === 'deposit' ? 'deposit' : null
  if (!body.sessionId || !paymentChoice || !Number.isSafeInteger(participants) || participants < 1) {
    return NextResponse.json({ error: 'Choisissez une date, un nombre de places et un mode de paiement.' }, { status: 400 })
  }

  const giftCode = typeof body.giftCode === 'string' ? body.giftCode.trim() : ''
  if (!giftCode && !stripeCheckoutConfigured()) {
    return NextResponse.json(
      { error: 'Le paiement en ligne est indisponible pour le moment.' },
      { status: 503 },
    )
  }

  try {
    const payload = await getPayload({ config })
    const result = await createCheckoutBooking(payload, {
      sessionId: body.sessionId,
      firstName: String(body.firstName || ''),
      lastName: String(body.lastName || ''),
      email: String(body.email || ''),
      phone: body.phone ? String(body.phone) : '',
      participants,
      paymentChoice,
      giftCode,
      childFirstNames: Array.isArray(body.childFirstNames) ? body.childFirstNames.filter((item): item is string => typeof item === 'string') : [],
    }, { origin: siteUrl(request.url) })
    if (result.confirmed) {
      return NextResponse.json({
        confirmed: true,
        reservationId: result.reservationId,
        chargeNowCents: 0,
        coveredCents: result.gift?.coveredCents ?? 0,
        balanceAfterCents: result.gift?.balanceAfterCents ?? 0,
      })
    }
    if (!result.checkoutUrl) {
      return NextResponse.json({ error: 'Le paiement n’a pas pu démarrer.' }, { status: 400 })
    }
    return NextResponse.json({
      url: result.checkoutUrl,
      reservationId: result.reservationId,
      chargeNowCents: result.gift?.dueCents ?? result.quote.chargeNowCents,
      balanceAfterCents: result.gift?.balanceAfterCents ?? result.quote.balanceAfterCents,
      coveredCents: result.gift?.coveredCents ?? 0,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Réservation impossible.'
    console.error('checkout', error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
