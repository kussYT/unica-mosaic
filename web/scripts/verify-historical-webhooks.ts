/**
 * Retraitement local des neuf paiements d’ateliers depuis le 9 décembre.
 * Fixtures seulement : aucune base de production, aucun appel Stripe, aucun e-mail.
 * La table stripe_webhook_events est vide pour ces événements avant le passage.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { processStripeEvent } from '../src/lib/stripe-fulfillment.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

delete process.env.RESERVATION_REVIEW_NOTIFY
delete process.env.STRIPE_SECRET_KEY
delete process.env.STRIPE_WEBHOOK_SECRET

const originalFetch = globalThis.fetch
let resendCalls = 0
globalThis.fetch = async (input, init) => {
  const url = String(input)
  if (url.includes('api.resend.com') || url.includes('api.stripe.com')) {
    resendCalls += 1
    return new Response(JSON.stringify({ message: 'appel externe interdit' }), { status: 500 })
  }
  return originalFetch(input, init)
}

const stamp = Date.now()
const payload = await getPayload({ config })
const pool = (payload.db as { pool: { query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }> } }).pool

type Snapshot = {
  ref: number
  id: number | string
  status: string
  paymentStatus: string
  paidCents: number
  balanceCents: number
  totalCents: number
  customerEmailSent: boolean
  staffEmailSent: boolean
  stripePaymentIntentId: string | null
}

const snapOf = (ref: number, doc: {
  id: number | string
  status?: string | null
  paymentStatus?: string | null
  paidCents?: number | null
  balanceCents?: number | null
  totalCents?: number | null
  customerEmailSent?: boolean | null
  staffEmailSent?: boolean | null
  stripePaymentIntentId?: string | null
}): Snapshot => ({
  ref,
  id: doc.id,
  status: String(doc.status),
  paymentStatus: String(doc.paymentStatus),
  paidCents: doc.paidCents ?? 0,
  balanceCents: doc.balanceCents ?? 0,
  totalCents: doc.totalCents ?? 0,
  customerEmailSent: doc.customerEmailSent === true,
  staffEmailSent: doc.staffEmailSent === true,
  stripePaymentIntentId: doc.stripePaymentIntentId || null,
})

const same = (before: Snapshot, after: Snapshot) =>
  before.status === after.status &&
  before.paymentStatus === after.paymentStatus &&
  before.paidCents === after.paidCents &&
  before.balanceCents === after.balanceCents &&
  before.customerEmailSent === after.customerEmailSent &&
  before.staffEmailSent === after.staffEmailSent &&
  before.stripePaymentIntentId === after.stripePaymentIntentId

let workshopId: number | string | null = null
let sessionId: number | string | null = null
const extraSessionIds: Array<number | string> = []
const created: Array<number | string> = []
const eventIds: string[] = []

const completed = (ref: number, reservationId: number | string, amount: number, paymentIntent: string) => {
  const id = `evt_hist_${ref}_${stamp}`
  eventIds.push(id)
  return {
    id,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_hist_${ref}_${stamp}`,
        object: 'checkout.session',
        amount_total: amount,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: paymentIntent,
        metadata: { reservationId: String(reservationId) },
      },
    },
  }
}

const expired = (ref: number, reservationId: number | string) => {
  const id = `evt_hist_${ref}_${stamp}`
  eventIds.push(id)
  return {
    id,
    object: 'event',
    type: 'checkout.session.expired',
    data: {
      object: {
        id: `cs_hist_${ref}_${stamp}`,
        object: 'checkout.session',
        amount_total: 0,
        currency: 'eur',
        payment_status: 'unpaid',
        status: 'expired',
        payment_intent: null,
        metadata: { reservationId: String(reservationId) },
      },
    },
  }
}

try {
  const beforeEvents = await pool.query(
    `SELECT COUNT(*)::int AS n FROM stripe_webhook_events WHERE event_id LIKE $1`,
    [`evt_hist_%_${stamp}`],
  )
  check(Number(beforeEvents.rows[0]?.n) === 0, 'Les événements de ce passage ne sont pas déjà en base')

  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'PIXEL KIDS',
      slug: `pixel-kids-hist-${stamp}`,
      summary: 'Fixture locale',
      description: 'Fixture locale, pas une séance de production.',
      priceCents: 7000,
      depositCents: 4000,
      _status: 'published',
    },
  })
  workshopId = workshop.id

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshop.id,
      startsAt: '2026-12-21T13:00:00.000Z',
      endsAt: '2026-12-21T16:00:00.000Z',
      capacity: 6,
      state: 'scheduled',
      _status: 'published',
    },
  })
  sessionId = session.id

  const paidFixtures = [
    { ref: 20, firstName: 'Acompte', paid: 4000, total: 7000, balance: 3000, mode: 'deposit' as const, at: '2026-12-09T12:00:00.000Z', intent: `pi_hist_20_${stamp}` },
    { ref: 23, firstName: 'Confirmee', paid: 6000, total: 6000, balance: 0, mode: 'full' as const, at: '2026-12-12T09:30:00.000Z', intent: `pi_hist_23_${stamp}` },
    { ref: 24, firstName: 'Confirmee', paid: 6000, total: 6000, balance: 0, mode: 'full' as const, at: '2026-12-12T13:32:00.000Z', intent: `pi_hist_24_${stamp}` },
    { ref: 25, firstName: 'Confirmee', paid: 6000, total: 6000, balance: 0, mode: 'full' as const, at: '2026-12-12T14:33:00.000Z', intent: `pi_hist_25_${stamp}` },
    { ref: 28, firstName: 'Confirmee', paid: 6000, total: 6000, balance: 0, mode: 'full' as const, at: '2026-12-14T12:00:00.000Z', intent: `pi_hist_28_${stamp}` },
    { ref: 32, firstName: 'Confirmee', paid: 6000, total: 6000, balance: 0, mode: 'full' as const, at: '2026-12-15T12:00:00.000Z', intent: `pi_hist_32_${stamp}` },
  ]

  const byRef = new Map<number, Snapshot>()

  for (const item of paidFixtures) {
    const doc = await payload.create({
      collection: 'reservations',
      overrideAccess: true,
      data: {
        session: session.id,
        firstName: item.firstName,
        lastName: `Fixture${item.ref}`,
        email: `fixture-${item.ref}-${stamp}@unica.local`,
        participants: 1,
        status: 'confirmed',
        origin: 'online',
        paymentMode: item.mode,
        paymentStatus: 'paid',
        totalCents: item.total,
        depositCents: item.mode === 'deposit' ? 4000 : 0,
        paidCents: item.paid,
        balanceCents: item.balance,
        giftCents: 0,
        confirmedAt: item.at,
        customerEmailSent: false,
        staffEmailSent: false,
        stripeCheckoutSessionId: `cs_hist_${item.ref}_${stamp}`,
        stripePaymentIntentId: item.intent,
      },
    })
    created.push(doc.id)
    byRef.set(item.ref, snapOf(item.ref, doc))
  }

  const closed = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(closed.state === 'full', 'Les six confirmées remplissent la séance')

  for (const ref of [27, 30]) {
    const doc = await payload.create({
      collection: 'reservations',
      overrideAccess: true,
      data: {
        session: session.id,
        firstName: 'Expire',
        lastName: `Fixture${ref}`,
        email: `fixture-${ref}-${stamp}@unica.local`,
        participants: 1,
        status: 'expired',
        origin: 'online',
        paymentMode: 'full',
        paymentStatus: 'failed',
        totalCents: 6000,
        paidCents: 0,
        balanceCents: 6000,
        giftCents: 0,
        customerEmailSent: false,
        staffEmailSent: false,
        stripeCheckoutSessionId: `cs_hist_${ref}_${stamp}`,
        expiredAt: '2026-12-12T18:00:00.000Z',
      },
    })
    created.push(doc.id)
    byRef.set(ref, snapOf(ref, doc))
  }

  const twentySix = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: session.id,
      firstName: 'Marie',
      lastName: 'Henneuse',
      email: `fixture-26-${stamp}@unica.local`,
      participants: 1,
      status: 'expired',
      origin: 'online',
      paymentMode: 'full',
      paymentStatus: 'exception',
      totalCents: 7000,
      paidCents: 0,
      balanceCents: 7000,
      giftCents: 0,
      customerEmailSent: false,
      staffEmailSent: false,
      stripeCheckoutSessionId: `cs_hist_26_${stamp}`,
      stripePaymentIntentId: 'pi_3UlsvjKReb5uY4GD1KhT7DRS',
      expiredAt: '2026-12-12T16:43:00.000Z',
    },
  })
  created.push(twentySix.id)

  // La production est restée « retenue » après l’échéance. Le déclencheur neuf
  // réécrirait cette ligne à l’insertion : on fige la fixture comme en production.
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_enforce_capacity_trigger`)
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(
    `UPDATE reservations
     SET status = 'held',
         held_until = '2026-12-12T16:43:00.000Z',
         expired_at = NULL,
         payment_status = 'exception',
         paid_cents = 0
     WHERE id = $1`,
    [twentySix.id],
  )
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_enforce_capacity_trigger`)

  const held = await payload.findByID({ collection: 'reservations', id: twentySix.id, overrideAccess: true })
  byRef.set(26, snapOf(26, held))
  check(held.status === 'held' && held.paymentStatus === 'exception', 'La fixture 26 est une retenue « à vérifier »')
  check(held.stripePaymentIntentId === 'pi_3UlsvjKReb5uY4GD1KhT7DRS', 'La fixture 26 porte le PaymentIntent connu')
  check((held.paidCents ?? 0) === 0, 'La fixture 26 n’a pas le montant marqué encaissé')

  const replay = async (ref: number, event: unknown) => {
    const before = byRef.get(ref)!
    await processStripeEvent(payload, event as never)
    const afterDoc = await payload.findByID({ collection: 'reservations', id: before.id, overrideAccess: true })
    const after = snapOf(ref, afterDoc)
    return { before, after }
  }

  const lines: string[] = []
  let event20: ReturnType<typeof completed> | null = null
  for (const ref of [20, 23, 24, 25, 28, 32]) {
    const item = paidFixtures.find((entry) => entry.ref === ref)!
    const event = completed(ref, byRef.get(ref)!.id, item.paid, item.intent)
    if (ref === 20) event20 = event
    const result = await replay(ref, event)
    const ok = same(result.before, result.after) && result.after.status === 'confirmed' && result.after.paymentStatus === 'paid'
    check(ok, `Réf. ${ref} réécrite ou reconfirmée`)
    lines.push(`Réf. ${ref} : confirmée, payée, ${item.paid / 100} €, inchangée, aucun e-mail.`)
  }

  const late = await replay(26, completed(26, byRef.get(26)!.id, 7000, 'pi_3UlsvjKReb5uY4GD1KhT7DRS'))
  const stays =
    same(late.before, late.after) &&
    late.after.status === 'held' &&
    late.after.paymentStatus === 'exception' &&
    late.after.status !== 'confirmed'
  check(stays, 'La référence 26 a été confirmée ou réécrite')
  lines.push('Réf. 26 : retenue, paiement à vérifier, 70 € non marqués encaissés, NON confirmée, aucun e-mail.')

  for (const ref of [27, 30]) {
    const result = await replay(ref, expired(ref, byRef.get(ref)!.id))
    const ok = same(result.before, result.after) && result.after.status === 'expired' && result.after.paymentStatus === 'failed'
    check(ok, `Réf. ${ref} réécrite par l’événement expiré`)
    lines.push(`Réf. ${ref} : expirée, non payée, paiement échoué, inchangée.`)
  }

  const duplicate = await processStripeEvent(payload, event20 as never)
  check('duplicate' in duplicate && duplicate.duplicate === true, 'Le même événement, une fois réussi, n’est pas retraité')
  const otherEventId = `evt_hist_20_autre_${stamp}`
  eventIds.push(otherEventId)
  const other = await processStripeEvent(payload, {
    ...event20,
    id: otherEventId,
  } as never)
  check(!('duplicate' in other) || other.duplicate !== true, 'Un autre événement reste lu même si la table était vide au départ')
  const still20 = await payload.findByID({ collection: 'reservations', id: byRef.get(20)!.id, overrideAccess: true })
  check(still20.paidCents === 4000 && still20.balanceCents === 3000 && still20.status === 'confirmed', 'Un second completed sur la 20 ne change pas l’acompte')
  check(still20.customerEmailSent !== true && still20.staffEmailSent !== true, 'Le second completed n’envoie pas les e-mails')

  const guardSession = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshopId,
      startsAt: '2026-12-22T13:00:00.000Z',
      endsAt: '2026-12-22T16:00:00.000Z',
      capacity: 1,
      state: 'full',
      manualFull: true,
      _status: 'published',
    },
  })
  extraSessionIds.push(guardSession.id)
  const guard = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: guardSession.id,
      firstName: 'Garde',
      lastName: 'Seance',
      email: `fixture-garde-${stamp}@unica.local`,
      participants: 1,
      status: 'expired',
      origin: 'online',
      paymentMode: 'full',
      paymentStatus: 'pending',
      totalCents: 7000,
      paidCents: 0,
      balanceCents: 7000,
      customerEmailSent: false,
      staffEmailSent: false,
      stripeCheckoutSessionId: `cs_hist_garde_${stamp}`,
    },
  })
  created.push(guard.id)
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_enforce_capacity_trigger`)
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(
    `UPDATE reservations
     SET status = 'held', held_until = '2026-12-12T16:43:00.000Z', expired_at = NULL, payment_status = 'pending'
     WHERE id = $1`,
    [guard.id],
  )
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_enforce_capacity_trigger`)

  const guardEventId = `evt_hist_garde_${stamp}`
  eventIds.push(guardEventId)
  await processStripeEvent(payload, {
    id: guardEventId,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_hist_garde_${stamp}`,
        object: 'checkout.session',
        amount_total: 7000,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: `pi_garde_${stamp}`,
        metadata: { reservationId: String(guard.id) },
      },
    },
  } as never)
  const guarded = await payload.findByID({ collection: 'reservations', id: guard.id, overrideAccess: true })
  check(guarded.status !== 'confirmed', 'Une retenue échue sur une séance complète n’est pas confirmée')
  check(guarded.paymentStatus === 'exception', 'Cette retenue échue passe à vérifier, sans être confirmée')
  check((guarded.paidCents ?? 0) === 0, 'Le montant de la retenue échue n’est pas marqué encaissé')
  lines.push('Garde-fou : retenue échue, séance complète, sans PaymentIntent préalable : non confirmée.')

  check(resendCalls === 0, `Un appel Resend ou Stripe a eu lieu (${resendCalls})`)
  check(process.env.RESERVATION_REVIEW_NOTIFY !== 'true', 'La notification à Marie reste éteinte')

  const stored = await pool.query(
    `SELECT event_id, succeeded_at IS NOT NULL AS done FROM stripe_webhook_events WHERE event_id = ANY($1::varchar[])`,
    [eventIds],
  )
  check(stored.rows.length === eventIds.length && stored.rows.every((row) => row.done === true), 'Les événements traités sont marqués après succès, pas avant')

  console.log(lines.join('\n'))
} catch (error) {
  failures.push(error instanceof Error ? error.stack || error.message : String(error))
} finally {
  globalThis.fetch = originalFetch
  await pool.query(`DROP TRIGGER IF EXISTS log_res_update_trigger ON reservations`).catch(() => undefined)
  await pool.query(`DROP FUNCTION IF EXISTS log_res_update()`).catch(() => undefined)
  await pool.query(`DROP TABLE IF EXISTS res_update_log`).catch(() => undefined)
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_sync_session_state_trigger`).catch(() => undefined)
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_enforce_capacity_trigger`).catch(() => undefined)
  if (eventIds.length) {
    await pool.query(`DELETE FROM stripe_webhook_events WHERE event_id = ANY($1::varchar[])`, [eventIds]).catch(() => undefined)
  }
  for (const id of created) {
    await payload.delete({ collection: 'reservations', id, overrideAccess: true }).catch(() => undefined)
  }
  if (sessionId != null) extraSessionIds.push(sessionId)
  for (const id of extraSessionIds) {
    await payload.delete({ collection: 'sessions', id, overrideAccess: true }).catch(() => undefined)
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

console.log('Neuf paiements retraités en local, sans e-mail et sans confirmer la référence 26.')
process.exit(0)
