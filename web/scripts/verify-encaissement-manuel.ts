/**
 * Encaissement manuel et débit de carte, base locale uniquement.
 * Stripe est simulé. Aucun e-mail, aucune base de production.
 */
import assert from 'node:assert/strict'
import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { createManualGiftCard } from '../src/lib/gift-card-admin.ts'
import { fulfillGiftCardCheckout } from '../src/lib/gift-cards.ts'
import { createCheckoutBooking, createOnSiteBooking } from '../src/lib/booking.ts'
import { getPaymentSettings } from '../src/lib/payment-settings.ts'
import { createStoreReservation } from '../src/lib/store.ts'

const target = new URL(process.env.DATABASE_URL ?? '')
assert(
  ['localhost', '127.0.0.1'].includes(target.hostname) && target.port === '5433' && target.pathname === '/unica_mosaic_local',
  'Vérification réservée à la base UNICA locale.',
)

let failed = false
const stamp = Date.now()
const payload = await getPayload({ config })
const cleanup: Array<() => Promise<unknown>> = []
const form = (input: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(input)) data.set(key, value)
  return data
}

const read = async (id: number | string) => payload.findByID({
  collection: 'reservations', id, depth: 0, overrideAccess: true,
})

try {
  const before = await getPaymentSettings(payload)
  const editor = await payload.create({
    collection: 'users',
    overrideAccess: true,
    data: { email: `encaissement-${stamp}@unica.local`, password: crypto.randomUUID(), role: 'editor' },
  })
  const user = { ...editor, collection: 'users' as const }
  cleanup.push(() => payload.delete({ collection: 'users', id: editor.id, overrideAccess: true }))

  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Contrôle encaissement',
      slug: `encaissement-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 7000,
      depositCents: 2000,
      _status: 'published',
    },
  })
  cleanup.push(() => payload.delete({ collection: 'workshops', id: workshop.id, overrideAccess: true }))

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    context: { skipRemainingSeats: true },
    data: {
      workshop: workshop.id,
      startsAt: '2099-09-12T12:00:00.000Z',
      endsAt: '2099-09-12T15:00:00.000Z',
      capacity: 12,
      state: 'scheduled',
      _status: 'published',
    },
  })
  cleanup.push(async () => {
    await payload.delete({ collection: 'reservations', where: { session: { equals: session.id } }, overrideAccess: true })
    await payload.delete({ collection: 'sessions', id: session.id, overrideAccess: true })
  })

  const reserve = (extra: Record<string, string>) => createStoreReservation(payload, user, form({
    session: String(session.id),
    firstName: 'Marie',
    lastName: 'Contrôle',
    participants: '1',
    ...extra,
  }))

  await reserve({ paid: '70' })
  const full = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { session: { equals: session.id } },
  })).docs[0]
  assert.equal(full.paymentStatus, 'paid')
  assert.equal(full.paidCents, 7000)
  assert.equal(full.balanceCents, 0)
  assert.equal(full.giftCents, 0)
  assert.notEqual(full.payOnSite, true)
  assert.equal(full.paymentMode, 'none')
  assert.equal(full.status, 'confirmed')

  await reserve({ paid: '30' })
  const partial = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { and: [{ session: { equals: session.id } }, { paidCents: { equals: 3000 } }, { giftCents: { equals: 0 } }] },
  })).docs[0]
  assert.equal(partial.paymentStatus, 'partial')
  assert.equal(partial.balanceCents, 4000)
  assert.notEqual(partial.payOnSite, true)

  await reserve({ gift: '20', paid: '0' })
  const voucher = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { and: [{ session: { equals: session.id } }, { giftCents: { equals: 2000 } }, { paidCents: { equals: 0 } }] },
  })).docs[0]
  assert.equal(voucher.balanceCents, 5000)
  assert.equal(voucher.paymentStatus, 'unpaid')

  const manualCard = await createManualGiftCard(payload, user, form({
    entry: 'counter', theme: 'kids', kind: 'amount', amount: '40',
    buyerName: 'Atelier', fromName: 'Atelier',
  }))
  const manualCode = manualCard.match(/Code : ([A-Z0-9-]+)/)?.[1] ?? ''
  assert.equal(manualCode.replace(/-/g, '').length, 28)
  await reserve({ giftCardCode: manualCode, paid: '30' })
  const withManualCard = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { and: [{ session: { equals: session.id } }, { giftCardCents: { equals: 4000 } }] },
  })).docs[0]
  assert.equal(withManualCard.paidCents, 3000)
  assert.equal(withManualCard.giftCents, 4000)
  assert.equal(withManualCard.balanceCents, 0)
  assert.equal(withManualCard.paymentStatus, 'paid')
  const manualCardDoc = await payload.find({
    collection: 'gift-cards', depth: 0, overrideAccess: true, limit: 1,
    where: { code: { equals: manualCode } },
  })
  cleanup.push(() => payload.delete({ collection: 'gift-cards', id: manualCardDoc.docs[0].id, overrideAccess: true }))
  assert.equal(manualCardDoc.docs[0].balanceCents, 0)
  assert.equal(manualCardDoc.docs[0].origin, 'manual')

  const legacy = await createManualGiftCard(payload, user, form({
    entry: 'already-sold', theme: 'adults', kind: 'amount', amount: '15',
    code: `LEGACY${String(stamp).slice(-4)}`,
    buyerName: 'Déjà vendue', fromName: 'Déjà vendue',
  }))
  const legacyCode = legacy.match(/Code : ([A-Z0-9-]+)/)?.[1] ?? ''
  assert.ok(legacyCode.length >= 8 && legacyCode.length < 28)
  await reserve({ giftCardCode: legacyCode, paid: '10' })
  const withLegacy = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { and: [{ session: { equals: session.id } }, { giftCardCents: { equals: 1500 } }] },
  })).docs[0]
  assert.equal(withLegacy.paidCents, 1000)
  assert.equal(withLegacy.giftCents, 1500)
  assert.equal(withLegacy.balanceCents, 4500)
  assert.equal(withLegacy.paymentStatus, 'partial')
  const legacyDoc = await payload.find({
    collection: 'gift-cards', depth: 0, overrideAccess: true, limit: 1,
    where: { code: { equals: legacyCode } },
  })
  cleanup.push(() => payload.delete({ collection: 'gift-cards', id: legacyDoc.docs[0].id, overrideAccess: true }))
  assert.equal(legacyDoc.docs[0].balanceCents, 0)

  const checkoutId = `cs_test_encaissement_${stamp}`
  const online = await payload.create({
    collection: 'gift-cards',
    overrideAccess: true,
    context: { giftCardCheckout: true },
    data: {
      theme: 'kids',
      kind: 'amount',
      initialCents: 2500,
      balanceCents: 2500,
      buyerName: 'Achat simulé',
      fromName: 'Achat simulé',
      deliveryEmail: 'ne-pas-envoyer@unica.local',
      status: 'pending',
      origin: 'online',
    },
  })
  cleanup.push(() => payload.delete({ collection: 'gift-cards', id: online.id, overrideAccess: true }))
  assert.equal(online.status, 'pending')
  await payload.update({
    collection: 'gift-cards',
    id: online.id,
    overrideAccess: true,
    context: { giftCardSession: true },
    data: { stripeCheckoutSessionId: checkoutId },
  })
  const activated = await fulfillGiftCardCheckout(payload, {
    id: checkoutId,
    payment_status: 'paid',
    metadata: { purpose: 'gift-card', giftCardId: String(online.id) },
    payment_intent: `pi_test_encaissement_${stamp}`,
  })
  assert.equal(activated.activated, true)
  const onlineCard = await payload.findByID({ collection: 'gift-cards', id: online.id, depth: 0, overrideAccess: true })
  assert.equal(onlineCard.origin, 'online')
  assert.equal(onlineCard.status, 'active')
  assert.equal(String(onlineCard.code).replace(/-/g, '').length, 28)
  await reserve({ gift: '20', giftCardCode: String(onlineCard.code), paid: '10' })
  const combined = (await payload.find({
    collection: 'reservations', depth: 0, overrideAccess: true, sort: '-createdAt', limit: 1,
    where: { and: [{ session: { equals: session.id } }, { giftCardCents: { equals: 2500 } }] },
  })).docs[0]
  assert.equal(combined.paidCents, 1000)
  assert.equal(combined.giftCents, 4500)
  assert.equal(combined.balanceCents, 1500)
  assert.equal(combined.paymentStatus, 'partial')
  const onlineAfter = await payload.findByID({ collection: 'gift-cards', id: online.id, depth: 0, overrideAccess: true })
  assert.equal(onlineAfter.balanceCents, 0)
  const again = await read(combined.id)
  assert.equal(again.giftCents, 4500)
  assert.equal(again.paidCents, 1000)

  if (!before.onSiteEnabled) {
    await assert.rejects(
      () => createOnSiteBooking(payload, {
        sessionId: session.id, participants: 1, firstName: 'Public', lastName: 'Sur place', email: 'ne-pas-envoyer@unica.local',
      }),
      /pas ouverte/,
    )
  }
  if (!before.depositEnabled) {
    await assert.rejects(
      () => createCheckoutBooking(payload, {
        sessionId: session.id, participants: 1, paymentChoice: 'deposit',
        firstName: 'Public', lastName: 'Acompte', email: 'ne-pas-envoyer@unica.local',
      }, { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } }),
      /acompte/,
    )
  }

  const after = await getPaymentSettings(payload)
  assert.deepEqual(after, before)
  assert.equal(after.depositEnabled, before.depositEnabled)
  assert.equal(after.onSiteEnabled, before.onSiteEnabled)
  assert.equal(after.onlineFullEnabled, before.onlineFullEnabled)

  console.log('Encaissement manuel : intégral, partiel, bon, cartes, solde — ok')
} catch (error) {
  failed = true
  console.error(error)
} finally {
  try {
    for (const step of cleanup.reverse()) await step().catch(() => undefined)
  } finally {
    await Promise.race([
      payload.destroy(),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
    process.exit(failed ? 1 : 0)
  }
}
