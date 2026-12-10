import { getPayload } from 'payload'
import Stripe from 'stripe'

import config from '../src/payload.config.ts'
import { canCancelBooking } from '../src/lib/booking-cancel.ts'
import { buildBookingQuote, computeBookingQuote, createCheckoutBooking, settlementForStripeAmount } from '../src/lib/booking.ts'
import { confirmPaidReservation, processStripeEvent } from '../src/lib/stripe-fulfillment.ts'
import { stripeConfigured, stripeLiveKeyRejected } from '../src/lib/stripe.ts'
import { getRemainingSeats } from '../src/lib/availability.ts'

const failures: string[] = []
const assert = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const deposit = computeBookingQuote({
  participants: 2,
  unitPriceCents: 4500,
  unitDepositCents: 1000,
  paymentChoice: 'deposit',
})
assert(deposit.totalCents === 9000, 'Total acompte 2 pers.')
assert(deposit.chargeNowCents === 2000, 'Charge acompte 2 pers.')
assert(deposit.balanceAfterCents === 7000, 'Solde acompte 2 pers.')

const full = computeBookingQuote({
  participants: 3,
  unitPriceCents: 4500,
  unitDepositCents: 1000,
  paymentChoice: 'full',
})
assert(full.chargeNowCents === 13500 && full.balanceAfterCents === 0, 'Paiement intégral 3 pers.')

const depositPaid = settlementForStripeAmount(
  { paymentMode: 'deposit', totalCents: deposit.totalCents, depositCents: deposit.depositCents },
  deposit.chargeNowCents,
)
assert(depositPaid?.paidCents === 2000 && depositPaid.balanceCents === 7000, 'Acompte exact : place confirmable, solde restant')
const fullPaid = settlementForStripeAmount(
  { paymentMode: 'full', totalCents: full.totalCents, depositCents: full.depositCents },
  full.chargeNowCents,
)
assert(fullPaid?.paidCents === 13500 && fullPaid.balanceCents === 0, 'Intégralité exacte : solde à zéro')
assert(
  settlementForStripeAmount({ paymentMode: 'deposit', totalCents: 9000, depositCents: 2000 }, 2500) === null,
  'Montant intermédiaire refusé',
)
assert(
  settlementForStripeAmount({ paymentMode: 'none', totalCents: 9000, depositCents: 2000 }, 2000) === null,
  'Inscription manuelle non réglée par un montant Stripe',
)

const previousStripeEnv = {
  key: process.env.STRIPE_SECRET_KEY,
  nodeEnv: process.env.NODE_ENV,
  allow: process.env.STRIPE_ALLOW_LIVE,
}
const restoreStripeEnv = () => {
  if (previousStripeEnv.key === undefined) delete process.env.STRIPE_SECRET_KEY
  else process.env.STRIPE_SECRET_KEY = previousStripeEnv.key
  if (previousStripeEnv.nodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = previousStripeEnv.nodeEnv
  if (previousStripeEnv.allow === undefined) delete process.env.STRIPE_ALLOW_LIVE
  else process.env.STRIPE_ALLOW_LIVE = previousStripeEnv.allow
}
try {
  process.env.NODE_ENV = 'development'
  delete process.env.STRIPE_ALLOW_LIVE
  process.env.STRIPE_SECRET_KEY = 'sk_test_verification_only'
  assert(stripeConfigured(), 'sk_test_ acceptée en local')
  assert(!stripeLiveKeyRejected(), 'sk_test_ non refusée comme clé live')

  process.env.STRIPE_SECRET_KEY = 'sk_live_verification_only'
  assert(stripeLiveKeyRejected(), 'sk_live_ refusée hors production')
  assert(!stripeConfigured(), 'sk_live_ inactive hors production')

  process.env.NODE_ENV = 'production'
  process.env.STRIPE_ALLOW_LIVE = 'false'
  assert(stripeLiveKeyRejected(), 'sk_live_ refusée sans STRIPE_ALLOW_LIVE=true')
  assert(!stripeConfigured(), 'sk_live_ inactive si STRIPE_ALLOW_LIVE n’est pas true')

  process.env.STRIPE_ALLOW_LIVE = 'true'
  assert(!stripeLiveKeyRejected(), 'sk_live_ autorisée en production avec STRIPE_ALLOW_LIVE=true')
  assert(stripeConfigured(), 'sk_live_ active seulement dans ce cas')

  process.env.NODE_ENV = 'test'
  assert(stripeLiveKeyRejected(), 'sk_live_ refusée si NODE_ENV n’est pas production')
} finally {
  restoreStripeEnv()
}

const stamp = Date.now()
const payload = await getPayload({ config })
let workshopId: number | string | null = null
let sessionId: number | string | null = null
const reservationIds: Array<number | string> = []

try {
  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Stripe lot 4B',
      slug: `stripe-4b-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 5000,
      depositCents: 1500,
      _status: 'published',
    },
  })
  workshopId = workshop.id

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshop.id,
      startsAt: '2099-12-10T09:00:00.000Z',
      endsAt: '2099-12-10T12:00:00.000Z',
      capacity: 2,
      state: 'scheduled',
      _status: 'published',
    },
  })
  sessionId = session.id
  const mockCheckout = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Contrôle',
    lastName: 'Plusieurs places',
    email: `checkout-${stamp}@unica.local`,
    participants: 2,
    paymentChoice: 'full',
  }, {
    origin: 'http://127.0.0.1:3016',
    createSession: async (params, options) => {
      assert(params.line_items?.[0]?.quantity === 2, 'Stripe reçoit deux places')
      assert(params.line_items?.[0]?.price_data?.unit_amount === 5000, 'Stripe reçoit le tarif intégral par place')
      assert((params.expires_at ?? 0) - Date.now() / 1000 > 1800, 'Stripe reçoit une marge au-delà du minimum')
      assert(params.success_url?.startsWith('http://127.0.0.1:3016/reservation/retour/') === true, 'Retour sur le bon port')
      const cancel = new URL(params.cancel_url!)
      const id = cancel.searchParams.get('reservation') ?? ''
      assert(canCancelBooking(id, cancel.searchParams.get('token'), payload.config.secret), 'Lien d’annulation signé')
      assert(!canCancelBooking(id, null, payload.config.secret), 'Une annulation sans signature est refusée')
      assert(Boolean(options.idempotencyKey), 'Clé d’idempotence Stripe')
      return { id: `cs_test_multi_${stamp}`, url: 'https://checkout.stripe.com/test-mock', expires_at: params.expires_at! }
    },
  })
  reservationIds.push(mockCheckout.reservationId)
  assert(mockCheckout.quote.chargeNowCents === 10000 && mockCheckout.quote.balanceAfterCents === 0, 'Montants intégraux pour deux places')
  assert((await getRemainingSeats(payload, session.id)) === 0, 'Les deux places sont retenues')
  await payload.update({ collection: 'reservations', id: mockCheckout.reservationId, overrideAccess: true, data: { status: 'cancelled' } })
  const tooMany = await buildBookingQuote(payload, session.id, 3, 'full').catch(() => null)
  assert(tooMany === null, 'Une commande qui dépasse la capacité est refusée')
  let stripeCalledForDeposit = false
  const refusedDeposit = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Acompte',
    lastName: 'Fermé',
    email: `deposit-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'deposit',
  }, {
    createSession: async () => {
      stripeCalledForDeposit = true
      throw new Error('Stripe ne doit pas être appelé.')
    },
  }).catch((error: unknown) => error)
  assert(refusedDeposit instanceof Error && refusedDeposit.message.includes('acompte'), 'Un acompte est refusé tant que le réglage est éteint')
  assert(stripeCalledForDeposit === false, 'Stripe n’est pas appelé quand l’acompte est fermé')

  const held = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Hold',
      lastName: 'Stripe',
      email: `hold-stripe-${stamp}@unica.local`,
      participants: 1,
      status: 'held',
      origin: 'online',
      paymentMode: 'deposit',
      paymentStatus: 'pending',
      totalCents: 5000,
      depositCents: 1500,
      paidCents: 0,
      heldUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
      stripeCheckoutSessionId: `cs_test_fake_${stamp}`,
    },
  })
  reservationIds.push(held.id)
  assert((await getRemainingSeats(payload, session.id)) === 1, 'Retenue Stripe occupe 1 place')

  // Webhook dupliqué (idempotence table)
  const fakeEvent = {
    id: `evt_test_${stamp}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_fake_${stamp}`,
        object: 'checkout.session',
        amount_total: 1500,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: `pi_test_${stamp}`,
        metadata: { reservationId: String(held.id) },
      },
    },
  } as unknown as Stripe.Event

  const first = await processStripeEvent(payload, fakeEvent)
  assert(!('duplicate' in first && first.duplicate), 'Premier webhook doit passer')
  const confirmed = await payload.findByID({ collection: 'reservations', id: held.id, overrideAccess: true })
  assert(confirmed.status === 'confirmed', 'Réservation confirmée après webhook')
  assert(confirmed.paidCents === 1500, 'paidCents = acompte encaissé')
  assert(confirmed.balanceCents === 3500, 'Solde restant exact')
  assert(confirmed.paymentStatus === 'paid', 'paymentStatus paid')

  const second = await processStripeEvent(payload, fakeEvent)
  assert('duplicate' in second && second.duplicate, 'Webhook dupliqué ignoré')
  const again = await payload.findByID({ collection: 'reservations', id: held.id, overrideAccess: true })
  assert(again.paidCents === 1500, 'Pas de double encaissement')

  // Annulation manuelle libère
  const manual = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Manuel',
      lastName: 'Annule',
      email: `manuel-${stamp}@unica.local`,
      participants: 1,
      status: 'confirmed',
      origin: 'manual',
      paymentMode: 'none',
      paymentStatus: 'unpaid',
      totalCents: 5000,
      paidCents: 0,
    },
  })
  reservationIds.push(manual.id)
  assert((await getRemainingSeats(payload, session.id)) === 0, 'Session pleine après manuel')
  await payload.update({
    collection: 'reservations',
    id: manual.id,
    overrideAccess: true,
    data: { status: 'cancelled' },
  })
  assert((await getRemainingSeats(payload, session.id)) === 1, 'Annulation manuelle libère la place')
  assert(manual.paymentStatus === 'unpaid' && manual.paidCents === 0, 'Manuel non présenté comme payé')

  const release = async (id: number | string) => {
    await payload.update({
      collection: 'reservations',
      id,
      overrideAccess: true,
      data: { status: 'cancelled' },
    })
  }

  const mismatched = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Mauvais',
      lastName: 'Montant',
      email: `mismatch-${stamp}@unica.local`,
      participants: 1,
      status: 'held',
      origin: 'online',
      paymentMode: 'deposit',
      paymentStatus: 'pending',
      totalCents: 5000,
      depositCents: 1500,
      paidCents: 0,
      balanceCents: 5000,
      heldUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
      stripeCheckoutSessionId: `cs_test_mismatch_${stamp}`,
    },
  })
  reservationIds.push(mismatched.id)
  await processStripeEvent(payload, {
    id: `evt_test_mismatch_${stamp}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_mismatch_${stamp}`,
        object: 'checkout.session',
        amount_total: 1600,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: `pi_test_mismatch_${stamp}`,
        metadata: { reservationId: String(mismatched.id) },
      },
    },
  } as unknown as Stripe.Event)
  const mismatchDoc = await payload.findByID({ collection: 'reservations', id: mismatched.id, overrideAccess: true })
  assert(mismatchDoc.status !== 'confirmed', 'Montant différent de l’acompte et de l’intégralité : non confirmé')
  assert(mismatchDoc.paymentStatus !== 'paid', 'Montant différent : pas marqué payé')
  assert(mismatchDoc.paidCents === 0, 'Montant différent : rien n’est encaissé sur la réservation')
  await release(mismatched.id)

  const unpaid = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Pas',
      lastName: 'Paye',
      email: `unpaid-${stamp}@unica.local`,
      participants: 1,
      status: 'held',
      origin: 'online',
      paymentMode: 'deposit',
      paymentStatus: 'pending',
      totalCents: 5000,
      depositCents: 1500,
      paidCents: 0,
      balanceCents: 5000,
      heldUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
      stripeCheckoutSessionId: `cs_test_unpaid_${stamp}`,
    },
  })
  reservationIds.push(unpaid.id)
  const unpaidSession = {
    id: `cs_test_unpaid_${stamp}`,
    object: 'checkout.session',
    amount_total: 1500,
    currency: 'eur',
    payment_status: 'unpaid',
    status: 'complete',
    payment_intent: `pi_test_unpaid_${stamp}`,
    metadata: { reservationId: String(unpaid.id) },
  } as unknown as Stripe.Checkout.Session
  await confirmPaidReservation(payload, unpaidSession)
  await processStripeEvent(payload, {
    id: `evt_test_unpaid_${stamp}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: { object: { ...unpaidSession, payment_status: 'no_payment_required' } },
  } as unknown as Stripe.Event)
  const unpaidDoc = await payload.findByID({ collection: 'reservations', id: unpaid.id, overrideAccess: true })
  assert(unpaidDoc.status === 'held', 'Paiement non paid : la réservation reste en retenue')
  assert(unpaidDoc.paymentStatus !== 'paid', 'Paiement non paid : pas marqué payé')
  await release(unpaid.id)

  const paidFull = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Solde',
      lastName: 'Zero',
      email: `full-${stamp}@unica.local`,
      participants: 1,
      status: 'held',
      origin: 'online',
      paymentMode: 'full',
      paymentStatus: 'pending',
      totalCents: 5000,
      depositCents: 1500,
      paidCents: 0,
      balanceCents: 5000,
      heldUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
      stripeCheckoutSessionId: `cs_test_full_${stamp}`,
    },
  })
  reservationIds.push(paidFull.id)
  await processStripeEvent(payload, {
    id: `evt_test_full_${stamp}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_full_${stamp}`,
        object: 'checkout.session',
        amount_total: 5000,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: `pi_test_full_${stamp}`,
        metadata: { reservationId: String(paidFull.id) },
      },
    },
  } as unknown as Stripe.Event)
  const fullDoc = await payload.findByID({ collection: 'reservations', id: paidFull.id, overrideAccess: true })
  assert(fullDoc.status === 'confirmed', 'Intégralité confirmée')
  assert(fullDoc.paidCents === 5000, 'paidCents = intégralité')
  assert(fullDoc.balanceCents === 0, 'Solde à zéro après intégralité')
  assert(fullDoc.paymentStatus === 'paid', 'Intégralité marquée payée')

  if (stripeConfigured()) {
    console.log('Stripe test configuré : parcours Checkout réel à valider via stripe listen + carte 4242.')
  } else {
    console.log('Stripe test non configuré : calculs, webhook idempotent et places validés sans appel réseau.')
  }
} finally {
  for (const id of reservationIds) {
    await payload.delete({ collection: 'reservations', id, overrideAccess: true }).catch(() => undefined)
  }
  if (sessionId != null) {
    await payload.delete({ collection: 'sessions', id: sessionId, overrideAccess: true }).catch(() => undefined)
  }
  if (workshopId != null) {
    await payload.delete({ collection: 'workshops', id: workshopId, overrideAccess: true }).catch(() => undefined)
  }
  await payload.destroy().catch(() => undefined)
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Réservation Stripe (lot 4B) vérifiée')
process.exit(0)
