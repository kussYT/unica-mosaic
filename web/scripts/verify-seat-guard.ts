/**
 * Places et webhook de réservation, base locale uniquement.
 * Stripe est simulé. Aucun e-mail, aucune base de production.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { createCheckoutBooking } from '../src/lib/booking.ts'
import { getRemainingSeats } from '../src/lib/availability.ts'
import { processStripeEvent } from '../src/lib/stripe-fulfillment.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const stamp = Date.now()
const payload = await getPayload({ config })
let workshopId: number | string | null = null
let sessionId: number | string | null = null
let reopenSessionId: number | string | null = null
const reservationIds: Array<number | string> = []

const mockSession = (id: string) =>
  async (params: { expires_at?: number }) => {
    return { id, url: 'https://checkout.stripe.com/test-mock', expires_at: params.expires_at || Math.floor(Date.now() / 1000) + 1860 }
  }

const paidEvent = (
  eventId: string,
  checkoutId: string,
  reservationId: number | string,
  amount: number,
) => ({
  id: eventId,
  object: 'event',
  type: 'checkout.session.completed',
  data: {
    object: {
      id: checkoutId,
      object: 'checkout.session',
      amount_total: amount,
      currency: 'eur',
      payment_status: 'paid',
      status: 'complete',
      payment_intent: `pi_${eventId}`,
      metadata: { reservationId: String(reservationId) },
    },
  },
})

try {
  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Garde places',
      slug: `garde-places-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 4500,
      depositCents: 0,
      _status: 'published',
    },
  })
  workshopId = workshop.id

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshop.id,
      startsAt: '2099-06-21T12:00:00.000Z',
      endsAt: '2099-06-21T15:00:00.000Z',
      capacity: 4,
      state: 'full',
      _status: 'published',
    },
  })
  sessionId = session.id
  const closed = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(closed.state === 'full' && closed.manualFull === true, 'Marquer complète à la main ferme la date')

  let stripeCalls = 0
  const refused = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Nouveau',
    lastName: 'Paiement',
    email: `complet-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
  }, {
    createSession: async () => {
      stripeCalls += 1
      throw new Error('Stripe ne doit pas être appelé.')
    },
  }).catch((error: unknown) => error)
  check(refused instanceof Error, 'Une date complète refuse le checkout')
  check(stripeCalls === 0, 'Aucune session Stripe n’est créée pour une date complète')

  await payload.update({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    data: { state: 'scheduled', capacity: 1 },
  })

  let parallelStripe = 0
  const book = (name: string) => createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: name,
    lastName: 'Course',
    email: `${name}-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
  }, {
    createSession: async (params) => {
      parallelStripe += 1
      return mockSession(`cs_${name}_${stamp}`)(params)
    },
  }).then((result) => ({ ok: true as const, result })).catch((error: unknown) => ({ ok: false as const, error }))

  const [first, second] = await Promise.all([book('ada'), book('bia')])
  const winners = [first, second].filter((item) => item.ok)
  check(winners.length === 1, 'Une seule des deux demandes simultanées obtient la dernière place')
  check(parallelStripe === 1, 'Une seule session Stripe est ouverte pour la dernière place')
  check((await getRemainingSeats(payload, session.id)) === 0, 'La place retenue ne reste pas disponible')
  if (first.ok) reservationIds.push(first.result.reservationId)
  if (second.ok) reservationIds.push(second.result.reservationId)

  const winnerId = winners[0]?.ok ? winners[0].result.reservationId : null
  const winnerCheckout = winners[0]?.ok ? winners[0].result.checkoutSessionId : ''
  const fullSession = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(fullSession.state === 'full', 'La retenue de la dernière place rend la date complète')
  if (winnerId && winnerCheckout) {
    const held = await payload.findByID({ collection: 'reservations', id: winnerId, overrideAccess: true })
    await processStripeEvent(payload, paidEvent(`evt_hold_${stamp}`, winnerCheckout, winnerId, 4500) as never)
    const confirmed = await payload.findByID({ collection: 'reservations', id: winnerId, overrideAccess: true })
    check(held.status === 'held' && confirmed.status === 'confirmed', 'La retenue qui a complété la date peut encore être confirmée')
    check(confirmed.paymentStatus === 'paid' && confirmed.paidCents === 4500, 'Le paiement de cette retenue est enregistré')
    await payload.update({
      collection: 'reservations',
      id: winnerId,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: { status: 'cancelled' },
    })
  }

  await payload.update({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    data: { state: 'scheduled', capacity: 1 },
  })

  let manualStripe = 0
  const online = createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Lina',
    lastName: 'Ligne',
    email: `lina-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
  }, {
    createSession: async (params) => {
      manualStripe += 1
      return mockSession(`cs_lina_${stamp}`)(params)
    },
  }).then((result) => ({ ok: true as const, id: result.reservationId })).catch(() => ({ ok: false as const, id: null }))

  const manual = payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Noah',
      lastName: 'Magasin',
      email: `noah-${stamp}@unica.local`,
      participants: 1,
      status: 'confirmed',
      origin: 'manual',
      paymentMode: 'none',
      paymentStatus: 'unpaid',
      totalCents: 4500,
      paidCents: 0,
      balanceCents: 4500,
    },
  }).then((doc) => ({ ok: true as const, id: doc.id })).catch(() => ({ ok: false as const, id: null }))

  const [onlineResult, manualResult] = await Promise.all([online, manual])
  if (onlineResult.id) reservationIds.push(onlineResult.id)
  if (manualResult.id) reservationIds.push(manualResult.id)
  const taken = Number(onlineResult.ok) + Number(manualResult.ok)
  check(taken === 1, 'Inscription manuelle et paiement en ligne ne prennent pas la même dernière place')
  check((await getRemainingSeats(payload, session.id)) === 0, 'Une seule place est occupée après la course')
  if (!onlineResult.ok) check(manualStripe === 0, 'Stripe n’est pas appelé si l’inscription manuelle a pris la place')

  for (const id of [...reservationIds]) {
    await payload.update({
      collection: 'reservations',
      id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: { status: 'cancelled' },
    }).catch(() => undefined)
  }

  await payload.update({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    data: { state: 'scheduled', capacity: 1 },
  })

  const abandoned = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Abandon',
    lastName: 'Paiement',
    email: `abandon-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
  }, { createSession: mockSession(`cs_abandon_${stamp}`) })
  reservationIds.push(abandoned.reservationId)
  check((await getRemainingSeats(payload, session.id)) === 0, 'La retenue occupe la place')
  await payload.update({
    collection: 'reservations',
    id: abandoned.reservationId,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: { heldUntil: new Date(Date.now() - 60_000).toISOString() },
  })
  const released = await payload.findByID({ collection: 'reservations', id: abandoned.reservationId, overrideAccess: true })
  check(released.status === 'expired', 'Une retenue échue est expirée')
  check((await getRemainingSeats(payload, session.id)) === 1, 'La place est libérée après abandon')

  await processStripeEvent(payload, paidEvent(`evt_late_${stamp}`, `cs_abandon_${stamp}`, abandoned.reservationId, 4500) as never)
  const late = await payload.findByID({ collection: 'reservations', id: abandoned.reservationId, overrideAccess: true })
  check(late.status !== 'confirmed', 'Un paiement après expiration ne confirme pas la place')
  check(late.paymentStatus === 'exception', 'Le paiement tardif reste à vérifier')
  check((late.paidCents ?? 0) === 0, 'Le montant n’est pas marqué comme encaissé')

  let secondStripe = 0
  const secondTry = await createCheckoutBooking(payload, {
    sessionId: session.id,
    firstName: 'Abandon',
    lastName: 'Paiement',
    email: `abandon-${stamp}@unica.local`,
    participants: 1,
    paymentChoice: 'full',
  }, {
    createSession: async () => {
      secondStripe += 1
      throw new Error('Stripe ne doit pas être rappelé.')
    },
  }).catch((error: unknown) => error)
  check(secondTry instanceof Error && secondStripe === 0, 'La même tentative ne peut pas payer une seconde fois')

  const retryReservation = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Retry',
      lastName: 'Webhook',
      email: `retry-${stamp}@unica.local`,
      participants: 1,
      status: 'held',
      origin: 'online',
      paymentMode: 'full',
      paymentStatus: 'pending',
      totalCents: 4500,
      depositCents: 0,
      paidCents: 0,
      balanceCents: 4500,
      heldUntil: new Date(Date.now() + 20 * 60_000).toISOString(),
      stripeCheckoutSessionId: `cs_retry_${stamp}`,
    },
  })
  reservationIds.push(retryReservation.id)
  const retryEventId = `evt_retry_${stamp}`
  await (payload.db as { pool: { query: (text: string, params?: unknown[]) => Promise<unknown> } }).pool.query(
    `INSERT INTO stripe_webhook_events (event_id, event_type, processed_at, succeeded_at)
     VALUES ($1, 'checkout.session.completed', NOW(), NULL)`,
    [retryEventId],
  )
  await processStripeEvent(payload, paidEvent(retryEventId, `cs_retry_${stamp}`, retryReservation.id, 4500) as never)
  const retried = await payload.findByID({ collection: 'reservations', id: retryReservation.id, overrideAccess: true })
  check(retried.status === 'confirmed' && retried.paidCents === 4500, 'Un webhook échoué puis retenté confirme une fois')
  const duplicate = await processStripeEvent(payload, paidEvent(retryEventId, `cs_retry_${stamp}`, retryReservation.id, 4500) as never)
  const still = await payload.findByID({ collection: 'reservations', id: retryReservation.id, overrideAccess: true })
  check('duplicate' in duplicate && duplicate.duplicate === true, 'Le second envoi du même événement est ignoré')
  check(still.paidCents === 4500, 'Le retry réussi ne double pas le montant')

  const missingId = `evt_missing_${stamp}`
  const missing = await processStripeEvent(payload, paidEvent(missingId, `cs_missing_${stamp}`, 9_000_000_001, 4500) as never)
    .then(() => null)
    .catch((error: unknown) => error)
  check(missing instanceof Error, 'Un webhook sans réservation échoue')
  const row = await (payload.db as { pool: { query: (text: string, params?: unknown[]) => Promise<{ rows: Array<{ succeeded_at: string | null }> }> } }).pool.query(
    `SELECT succeeded_at FROM stripe_webhook_events WHERE event_id = $1`,
    [missingId],
  )
  check(row.rows[0] != null && row.rows[0].succeeded_at == null, 'L’échec laisse l’événement retentable')
  const missingAgain = await processStripeEvent(payload, paidEvent(missingId, `cs_missing_${stamp}`, 9_000_000_001, 4500) as never)
    .then(() => 'ok')
    .catch(() => 'again')
  check(missingAgain === 'again', 'Le retry d’un échec n’est pas traité comme un doublon')

  const reopenSession = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshop.id,
      startsAt: '2099-07-12T12:00:00.000Z',
      endsAt: '2099-07-12T15:00:00.000Z',
      capacity: 1,
      state: 'scheduled',
      _status: 'published',
    },
  })
  reopenSessionId = reopenSession.id
  const seated = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: reopenSession.id,
      firstName: 'Place',
      lastName: 'Prise',
      email: `place-${stamp}@unica.local`,
      participants: 1,
      status: 'confirmed',
      origin: 'online',
      paymentMode: 'none',
      paymentStatus: 'unpaid',
      totalCents: 4500,
      paidCents: 0,
      balanceCents: 4500,
    },
  })
  reservationIds.push(seated.id)
  const filled = await payload.findByID({
    collection: 'sessions',
    id: reopenSession.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(filled.state === 'full' && filled.manualFull !== true, 'Une séance remplie par les inscrits n’est pas une fermeture manuelle')
  await payload.update({
    collection: 'reservations',
    id: seated.id,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: { status: 'cancelled' },
  })
  const reopened = await payload.findByID({
    collection: 'sessions',
    id: reopenSession.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(reopened.state === 'scheduled', 'Annuler sur une séance non fermée à la main libère la place')
  check((await getRemainingSeats(payload, reopenSession.id)) === 1, 'La place annulée redevient disponible')

  await payload.update({
    collection: 'sessions',
    id: reopenSession.id,
    overrideAccess: true,
    data: { state: 'full', capacity: 1 },
  })
  const closedByHand = await payload.findByID({
    collection: 'sessions',
    id: reopenSession.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(closedByHand.manualFull === true && closedByHand.state === 'full', 'Cocher complète ferme la séance à la main')
  const kept = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: {
      session: reopenSession.id,
      firstName: 'Deja',
      lastName: 'Inscrite',
      email: `deja-${stamp}@unica.local`,
      participants: 1,
      status: 'confirmed',
      origin: 'manual',
      paymentMode: 'none',
      paymentStatus: 'unpaid',
      totalCents: 4500,
      paidCents: 0,
      balanceCents: 4500,
    },
  }).catch(() => null)
  if (kept) reservationIds.push(kept.id)
  if (kept) {
    await payload.update({
      collection: 'reservations',
      id: kept.id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: { status: 'cancelled' },
    })
  }
  const stillClosed = await payload.findByID({
    collection: 'sessions',
    id: reopenSession.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(stillClosed.state === 'full' && stillClosed.manualFull === true, 'Une annulation ne rouvre pas une séance fermée à la main')
} finally {
  for (const id of reservationIds) {
    await payload.delete({ collection: 'reservations', id, overrideAccess: true }).catch(() => undefined)
  }
  if (sessionId != null) {
    await payload.delete({ collection: 'sessions', id: sessionId, overrideAccess: true }).catch(() => undefined)
  }
  if (reopenSessionId != null) {
    await payload.delete({ collection: 'sessions', id: reopenSessionId, overrideAccess: true }).catch(() => undefined)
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

console.log('Places, date complète, courses simultanées et webhook retentable vérifiés.')
process.exit(0)
