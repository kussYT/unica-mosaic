/**
 * Code cadeau sur la réservation publique. Base locale, Stripe simulé, aucun e-mail.
 * La carte vaut les centimes stockés à l’achat, pas un tarif d’atelier recalculé.
 */
import assert from 'node:assert/strict'
import { getPayload } from 'payload'
import type Stripe from 'stripe'

import config from '../src/payload.config.ts'
import { getRemainingSeats } from '../src/lib/availability.ts'
import { createCheckoutBooking } from '../src/lib/booking.ts'
import { GIFT_REFUSAL, PublicGiftError, quotePublicGiftCard } from '../src/lib/gift-card-public.ts'
import { getPaymentSettings } from '../src/lib/payment-settings.ts'
import { confirmPaidReservation, expireCheckoutReservation } from '../src/lib/stripe-fulfillment.ts'

delete process.env.RESEND_API_KEY

const target = new URL(process.env.DATABASE_URL ?? '')
assert(
  ['localhost', '127.0.0.1'].includes(target.hostname) && target.port === '5433' && target.pathname === '/unica_mosaic_local',
  'Vérification réservée à la base UNICA locale.',
)

const stamp = Date.now()
const payload = await getPayload({ config })
const forbiddenSessions = new Set([19, 23, 25, 26, 35])
const forbiddenReservations = new Set([20, 26])
const cleanup: Array<() => Promise<unknown>> = []

const card = async (data: Record<string, unknown>) => {
  const created = await payload.create({
    collection: 'gift-cards',
    overrideAccess: true,
    data: {
      theme: 'adults',
      origin: 'manual',
      status: 'active',
      buyerName: 'Contrôle',
      fromName: 'UNICA',
      recipientName: 'Client',
      ...data,
    },
  })
  cleanup.push(() => payload.delete({ collection: 'gift-cards', id: created.id, overrideAccess: true }))
  return created
}

const quoteError = async (code: string, sessionId: number, participants = 1) => {
  try {
    await quotePublicGiftCard(payload, { code, sessionId, participants, callerKey: `q-${code}-${participants}-${stamp}` })
    return ''
  } catch (error) {
    return error instanceof PublicGiftError ? error.message : error instanceof Error ? error.message : 'autre'
  }
}

try {
  const before = await getPaymentSettings(payload)
  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Contrôle carte publique',
      slug: `gift-public-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 6000,
      depositCents: 2000,
      _status: 'published',
    },
  })
  cleanup.push(() => payload.delete({ collection: 'workshops', id: workshop.id, overrideAccess: true }))

  const other = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Autre atelier carte',
      slug: `gift-public-autre-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 6000,
      depositCents: 0,
      _status: 'published',
    },
  })
  cleanup.push(() => payload.delete({ collection: 'workshops', id: other.id, overrideAccess: true }))

  const priced = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Atelier tarif changé',
      slug: `gift-public-tarif-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 8000,
      depositCents: 0,
      _status: 'published',
    },
  })
  cleanup.push(() => payload.delete({ collection: 'workshops', id: priced.id, overrideAccess: true }))

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    context: { skipRemainingSeats: true },
    data: {
      workshop: workshop.id,
      startsAt: '2099-10-02T12:00:00.000Z',
      endsAt: '2099-10-02T15:00:00.000Z',
      capacity: 8,
      state: 'scheduled',
      _status: 'published',
    },
  })
  const pricedSession = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    context: { skipRemainingSeats: true },
    data: {
      workshop: priced.id,
      startsAt: '2099-10-03T12:00:00.000Z',
      endsAt: '2099-10-03T15:00:00.000Z',
      capacity: 4,
      state: 'scheduled',
      _status: 'published',
    },
  })
  const tiny = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    context: { skipRemainingSeats: true },
    data: {
      workshop: workshop.id,
      startsAt: '2099-10-04T12:00:00.000Z',
      endsAt: '2099-10-04T15:00:00.000Z',
      capacity: 1,
      state: 'scheduled',
      _status: 'published',
    },
  })
  for (const id of [session.id, pricedSession.id, tiny.id]) {
    assert(!forbiddenSessions.has(Number(id)), 'Séance de production non utilisée')
    cleanup.push(async () => {
      await payload.delete({ collection: 'reservations', where: { session: { equals: id } }, overrideAccess: true })
      await payload.delete({ collection: 'sessions', id, overrideAccess: true, context: { skipRemainingSeats: true } })
    })
  }

  const seatsBeforeCard = await getRemainingSeats(payload, session.id)
  const linked = await card({
    code: `LINK${stamp}AAAA`,
    kind: 'workshop',
    workshop: workshop.id,
    initialCents: 6000,
    balanceCents: 6000,
  })
  assert.equal(await getRemainingSeats(payload, session.id), seatsBeforeCard, 'L’achat de la carte ne retient pas de place')

  const fullCard = await card({
    code: `FULL${stamp}AAAA`,
    kind: 'amount',
    initialCents: 6000,
    balanceCents: 6000,
  })
  const partialCard = await card({
    code: `PART${stamp}AAAA`,
    kind: 'amount',
    initialCents: 2500,
    balanceCents: 2500,
  })
  const largeCard = await card({
    code: `BIGC${stamp}AAAA`,
    kind: 'amount',
    initialCents: 10000,
    balanceCents: 10000,
  })
  const oldPrice = await card({
    code: `OLD${stamp}AAAAA`,
    kind: 'amount',
    initialCents: 6000,
    balanceCents: 6000,
  })
  await card({ code: `PEND${stamp}AAAA`, kind: 'amount', initialCents: 6000, balanceCents: 6000, status: 'pending' })
  await card({ code: `ZERO${stamp}AAAA`, kind: 'amount', initialCents: 6000, balanceCents: 0, status: 'redeemed' })
  await card({
    code: `EXPR${stamp}AAAA`,
    kind: 'amount',
    initialCents: 6000,
    balanceCents: 6000,
    expiresAt: '2000-01-01T00:00:00.000Z',
  })
  const raceCard = await card({
    code: `RACE${stamp}AAAA`,
    kind: 'amount',
    initialCents: 6000,
    balanceCents: 6000,
  })

  assert.equal(await quoteError('INCONNU99999', session.id), GIFT_REFUSAL.missing)
  assert.equal(await quoteError(`PEND${stamp}AAAA`, session.id), GIFT_REFUSAL.unpaid)
  assert.equal(await quoteError(`ZERO${stamp}AAAA`, session.id), GIFT_REFUSAL.empty)
  assert.equal(await quoteError(`EXPR${stamp}AAAA`, session.id), GIFT_REFUSAL.expired)
  assert.equal(await quoteError(`LINK${stamp}AAAA`, pricedSession.id), GIFT_REFUSAL.workshop)

  const heldAll = await card({
    code: `HOLD${stamp}AAAA`,
    kind: 'amount',
    initialCents: 3000,
    balanceCents: 3000,
  })
  const blocker = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Retenue',
    lastName: 'Ouverte',
    email: `hold-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
    giftCode: `HOLD${stamp}AAAA`,
  }, {
    createSession: async (params) => {
      assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 3000)
      return { id: `cs_hold_${stamp}`, url: 'https://checkout.stripe.test/hold', expires_at: params.expires_at! }
    },
  })
  assert.equal(blocker.confirmed, false)
  assert(!forbiddenReservations.has(Number(blocker.reservationId)))
  assert.equal(await quoteError(`HOLD${stamp}AAAA`, session.id), GIFT_REFUSAL.insufficient)

  const covered = await quotePublicGiftCard(payload, {
    code: `FULL${stamp}AAAA`,
    sessionId: session.id,
    participants: 1,
    callerKey: `full-${stamp}`,
  })
  assert.equal(covered.totalCents, 6000)
  assert.equal(covered.coveredCents, 6000)
  assert.equal(covered.dueCents, 0)
  assert.equal(covered.balanceAfterCents, 0)

  let stripeOnFull = false
  const full = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Couvert',
    lastName: 'Total',
    email: `full-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
    giftCode: `FULL${stamp}AAAA`,
  }, {
    createSession: async () => {
      stripeOnFull = true
      throw new Error('Stripe ne doit pas être appelé.')
    },
  })
  assert.equal(stripeOnFull, false)
  assert.equal(full.confirmed, true)
  const fullDoc = await payload.findByID({ collection: 'reservations', id: full.reservationId, depth: 0, overrideAccess: true })
  assert.equal(fullDoc.status, 'confirmed')
  assert.equal(fullDoc.paymentStatus, 'paid')
  assert.equal(fullDoc.giftCardCents, 6000)
  assert.equal(fullDoc.balanceCents, 0)
  assert.match(String(fullDoc.adminNote || ''), /E-mail client/)
  const fullCardAfter = await payload.findByID({ collection: 'gift-cards', id: fullCard.id, depth: 0, overrideAccess: true })
  assert.equal(fullCardAfter.balanceCents, 0)
  assert.equal(fullCardAfter.status, 'redeemed')

  const largeQuote = await quotePublicGiftCard(payload, {
    code: `BIGC${stamp}AAAA`,
    sessionId: session.id,
    participants: 1,
    callerKey: `big-${stamp}`,
  })
  assert.equal(largeQuote.coveredCents, 6000)
  assert.equal(largeQuote.dueCents, 0)
  assert.equal(largeQuote.balanceAfterCents, 4000)
  const large = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Solde',
    lastName: 'Restant',
    email: `big-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
    giftCode: `BIGC${stamp}AAAA`,
  }, { createSession: async () => { throw new Error('Stripe ne doit pas être appelé.') } })
  assert.equal(large.confirmed, true)
  const largeAfter = await payload.findByID({ collection: 'gift-cards', id: largeCard.id, depth: 0, overrideAccess: true })
  assert.equal(largeAfter.balanceCents, 4000)
  assert.equal(largeAfter.status, 'active')

  const priceQuote = await quotePublicGiftCard(payload, {
    code: `OLD${stamp}AAAAA`,
    sessionId: pricedSession.id,
    participants: 1,
    callerKey: `old-${stamp}`,
  })
  assert.equal(priceQuote.initialCents, 6000)
  assert.equal(priceQuote.totalCents, 8000)
  assert.equal(priceQuote.coveredCents, 6000)
  assert.equal(priceQuote.dueCents, 2000)
  assert.equal(priceQuote.balanceAfterCents, 0)

  const partial = await createCheckoutBooking(payload, {
    sessionId: pricedSession.id,
    firstName: 'Complément',
    lastName: 'Carte',
    email: `part-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
    giftCode: `OLD${stamp}AAAAA`,
  }, {
    createSession: async (params) => {
      assert.equal(params.line_items?.[0]?.quantity, 1)
      assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 2000)
      return { id: `cs_part_${stamp}`, url: 'https://checkout.stripe.test/part', expires_at: params.expires_at! }
    },
  })
  assert.equal(partial.confirmed, false)
  const partialHeld = await payload.findByID({ collection: 'reservations', id: partial.reservationId, depth: 0, overrideAccess: true })
  assert.equal(partialHeld.status, 'held')
  assert.notEqual(partialHeld.paymentStatus, 'paid')
  const oldBeforePay = await payload.findByID({ collection: 'gift-cards', id: oldPrice.id, depth: 0, overrideAccess: true })
  assert.equal(oldBeforePay.balanceCents, 6000)

  await confirmPaidReservation(payload, {
    id: `cs_part_${stamp}`,
    payment_status: 'unpaid',
    amount_total: 2000,
    currency: 'eur',
    payment_intent: null,
  } as unknown as Stripe.Checkout.Session)
  const stillHeld = await payload.findByID({ collection: 'reservations', id: partial.reservationId, depth: 0, overrideAccess: true })
  assert.equal(stillHeld.status, 'held')
  const unpaidCard = await payload.findByID({ collection: 'gift-cards', id: oldPrice.id, depth: 0, overrideAccess: true })
  assert.equal(unpaidCard.balanceCents, 6000)

  const paidOnce = await confirmPaidReservation(payload, {
    id: `cs_part_${stamp}`,
    payment_status: 'paid',
    amount_total: 2000,
    currency: 'eur',
    payment_intent: `pi_part_${stamp}`,
  } as unknown as Stripe.Checkout.Session)
  assert.equal(paidOnce.reservation.status, 'confirmed')
  const paidDoc = await payload.findByID({ collection: 'reservations', id: partial.reservationId, depth: 0, overrideAccess: true })
  assert.equal(paidDoc.paymentStatus, 'paid')
  assert.equal(paidDoc.paidCents, 2000)
  assert.equal(paidDoc.balanceCents, 0)
  assert.equal(paidDoc.giftCents, 6000)
  const oldAfter = await payload.findByID({ collection: 'gift-cards', id: oldPrice.id, depth: 0, overrideAccess: true })
  assert.equal(oldAfter.balanceCents, 0)
  await confirmPaidReservation(payload, {
    id: `cs_part_${stamp}`,
    payment_status: 'paid',
    amount_total: 2000,
    currency: 'eur',
    payment_intent: `pi_part_${stamp}`,
  } as unknown as Stripe.Checkout.Session)
  const oldTwice = await payload.findByID({ collection: 'gift-cards', id: oldPrice.id, depth: 0, overrideAccess: true })
  assert.equal(oldTwice.balanceCents, 0)

  const abandon = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Abandon',
    lastName: 'Complément',
    email: `abandon-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
    giftCode: `PART${stamp}AAAA`,
  }, {
    createSession: async (params) => {
      assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 3500)
      return { id: `cs_abandon_${stamp}`, url: 'https://checkout.stripe.test/abandon', expires_at: params.expires_at! }
    },
  })
  const seatsWhileHeld = await getRemainingSeats(payload, session.id)
  await expireCheckoutReservation(payload, {
    id: `cs_abandon_${stamp}`,
    payment_status: 'unpaid',
    status: 'expired',
    amount_total: null,
    currency: 'eur',
  } as unknown as Stripe.Checkout.Session)
  const abandoned = await payload.findByID({ collection: 'reservations', id: abandon.reservationId, depth: 0, overrideAccess: true })
  assert.equal(abandoned.status, 'expired')
  assert.notEqual(abandoned.status, 'confirmed')
  const partialAfter = await payload.findByID({ collection: 'gift-cards', id: partialCard.id, depth: 0, overrideAccess: true })
  assert.equal(partialAfter.balanceCents, 2500)
  assert.equal(await getRemainingSeats(payload, session.id), (seatsWhileHeld ?? 0) + 1)

  const same = await quotePublicGiftCard(payload, {
    code: `LINK${stamp}AAAA`,
    sessionId: session.id,
    participants: 1,
    callerKey: `link-${stamp}`,
  })
  assert.equal(same.coveredCents, 6000)
  assert.equal(linked.kind, 'workshop')

  await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: tiny.id,
      firstName: 'Place',
      lastName: 'Prise',
      email: `full-seat-${stamp}@unica.local`,
      participants: 1,
      status: 'confirmed',
      origin: 'manual',
      paymentStatus: 'paid',
      totalCents: 6000,
      paidCents: 6000,
      balanceCents: 0,
    },
  })
  assert.equal(await quoteError(`LINK${stamp}AAAA`, tiny.id), GIFT_REFUSAL.full)

  const raced = await Promise.allSettled([
    createCheckoutBooking(payload, {
      sessionId: session.id,
      firstName: 'Course',
      lastName: 'Un',
      email: `race-a-${stamp}@unica.local`,
      participants: 1,
      paymentChoice: 'full',
      giftCode: `RACE${stamp}AAAA`,
    }, { createSession: async () => { throw new Error('Stripe ne doit pas être appelé.') } }),
    createCheckoutBooking(payload, {
      sessionId: session.id,
      firstName: 'Course',
      lastName: 'Deux',
      email: `race-b-${stamp}@unica.local`,
      participants: 1,
      paymentChoice: 'full',
      giftCode: `RACE${stamp}AAAA`,
    }, { createSession: async () => { throw new Error('Stripe ne doit pas être appelé.') } }),
  ])
  const won = raced.filter((item) => item.status === 'fulfilled')
  assert.equal(won.length, 1)
  const raceAfter = await payload.findByID({ collection: 'gift-cards', id: raceCard.id, depth: 0, overrideAccess: true })
  assert.equal(raceAfter.balanceCents, 0)

  const after = await getPaymentSettings(payload)
  assert.equal(after.onlineFullEnabled, before.onlineFullEnabled)
  assert.equal(after.depositEnabled, before.depositEnabled)
  assert.equal(after.onSiteEnabled, before.onSiteEnabled)
  assert.equal(heldAll.status, 'active')
  console.log('verify-gift-public ok')
} finally {
  await Promise.race([
    (async () => {
      for (const step of cleanup.reverse()) {
        await step().catch(() => undefined)
      }
    })(),
    new Promise((resolve) => setTimeout(resolve, 20000)),
  ])
}
process.exit(0)
