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
process.env.RESEND_API_KEY = 're_test_mock'
process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
process.env.BOOKING_NOTIFY_EMAIL = 'catchup@unica.local'

const originalFetch = globalThis.fetch
let resendCalls = 0
globalThis.fetch = async (input, init) => {
  const url = String(input)
  if (url.includes('api.stripe.com')) {
    resendCalls += 1
    return new Response(JSON.stringify({ message: 'Stripe live interdit' }), { status: 500 })
  }
  if (url.includes('api.resend.com')) {
    resendCalls += 1
    const body = JSON.parse(String(init?.body || '{}')) as { to?: string[] }
    const to = String(body.to?.[0] || '')
    if (to.endsWith('@unica.local') || to === 'catchup@unica.local') {
      return new Response(JSON.stringify({ id: 'sim-local' }), { status: 200 })
    }
    return new Response(JSON.stringify({ message: 'destinataire refusé' }), { status: 403 })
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
        customerEmailSent: item.ref !== 20,
        staffEmailSent: item.ref !== 20,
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
  const late = await replay(26, completed(26, byRef.get(26)!.id, 7000, 'pi_3UlsvjKReb5uY4GD1KhT7DRS'))
  const stays =
    same(late.before, late.after) &&
    late.after.status === 'held' &&
    late.after.paymentStatus === 'exception' &&
    late.after.status !== 'confirmed'
  check(stays, 'La référence 26 a été confirmée ou réécrite')
  lines.push('Réf. 26 : retenue, paiement à vérifier, 70 € non marqués encaissés, NON confirmée, aucun e-mail.')

  for (const ref of [20, 23, 24, 25, 28, 32]) {
    const item = paidFixtures.find((entry) => entry.ref === ref)!
    const event = completed(ref, byRef.get(ref)!.id, item.paid, item.intent)
    if (ref === 20) event20 = event
    const callsBefore = resendCalls
    const result = await replay(ref, event)
    const moneySame =
      result.before.paidCents === result.after.paidCents &&
      result.before.balanceCents === result.after.balanceCents &&
      result.before.status === result.after.status &&
      result.before.paymentStatus === result.after.paymentStatus &&
      result.after.status === 'confirmed' &&
      result.after.paymentStatus === 'paid'
    if (ref === 20) {
      check(moneySame, 'Réf. 20 : le montant ou le statut a bougé')
      check(result.before.customerEmailSent === false && result.after.customerEmailSent === true, 'Réf. 20 : le courrier manquant n’est pas rattrapé')
      check(result.after.staffEmailSent === true, 'Réf. 20 : la notification atelier manquante n’est pas rattrapée')
      check(resendCalls === callsBefore + 2, 'Réf. 20 : un seul courrier client et une seule notification')
      lines.push('Réf. 20 : confirmée, acompte 40 € sur 70, e-mails encore non marqués : un rattrapage simulé, montant inchangé.')
    } else {
      check(moneySame && same(result.before, result.after), `Réf. ${ref} réécrite ou renvoyée`)
      check(resendCalls === callsBefore, `Réf. ${ref} a déclenché un e-mail`)
      lines.push(`Réf. ${ref} : confirmée, payée, ${item.paid / 100} €, e-mails déjà marqués, aucun renvoi.`)
    }
  }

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
  const callsBeforeSecond = resendCalls
  const other = await processStripeEvent(payload, {
    ...event20,
    id: otherEventId,
  } as never)
  check(!('duplicate' in other) || other.duplicate !== true, 'Un autre événement reste lu même si la table était vide au départ')
  const still20 = await payload.findByID({ collection: 'reservations', id: byRef.get(20)!.id, overrideAccess: true })
  check(still20.paidCents === 4000 && still20.balanceCents === 3000 && still20.status === 'confirmed', 'Un second completed sur la 20 ne change pas l’acompte')
  check(still20.customerEmailSent === true && still20.staffEmailSent === true, 'Le rattrapage de la 20 reste marqué envoyé')
  check(resendCalls === callsBeforeSecond, 'Le second completed de la 20 ne renvoie pas')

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

  const shape = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshopId,
      startsAt: '2026-12-21T13:00:00.000Z',
      endsAt: '2026-12-21T15:00:00.000Z',
      capacity: 8,
      state: 'scheduled',
      _status: 'published',
    },
  })
  extraSessionIds.push(shape.id)
  for (let seat = 0; seat < 6; seat += 1) {
    const taken = await payload.create({
      collection: 'reservations',
      overrideAccess: true,
      data: {
        session: shape.id,
        firstName: 'Place',
        lastName: `Occupe${seat}`,
        email: `occupe-${seat}-${stamp}@unica.local`,
        participants: 1,
        status: 'confirmed',
        origin: 'online',
        paymentMode: 'full',
        paymentStatus: 'paid',
        totalCents: 3500,
        paidCents: 3500,
        balanceCents: 0,
        giftCents: 0,
        customerEmailSent: true,
        staffEmailSent: true,
      },
    })
    created.push(taken.id)
  }
  await pool.query(`UPDATE sessions SET state = 'full' WHERE id = $1`, [shape.id])
  const shapeRow = await pool.query(
    `SELECT s.state::text AS state, s.manual_full, v.version_state::text AS version_state
     FROM sessions s
     JOIN _sessions_v v ON v.parent_id = s.id AND v.latest = true
     WHERE s.id = $1`,
    [shape.id],
  )
  check(shapeRow.rows[0]?.state === 'full' && shapeRow.rows[0]?.manual_full !== true, 'La fixture forcée complète par SQL n’a pas encore la case manuelle')
  check(shapeRow.rows[0]?.version_state === 'scheduled', 'La dernière version publiée de cette séance reste programmée')
  const lapsed = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: shape.id,
      firstName: 'Marie',
      lastName: 'Henneuse',
      email: `forme-26-${stamp}@unica.local`,
      participants: 2,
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
      stripeCheckoutSessionId: `cs_forme_26_${stamp}`,
      stripePaymentIntentId: 'pi_3UlsvjKReb5uY4GD1KhT7DRS',
      expiredAt: '2026-12-12T16:43:00.000Z',
    },
  })
  created.push(lapsed.id)
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_enforce_capacity_trigger`)
  await pool.query(`ALTER TABLE reservations DISABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(
    `UPDATE reservations
     SET status = 'held', held_until = '2026-12-12T16:43:00.000Z', expired_at = NULL, payment_status = 'exception', paid_cents = 0
     WHERE id = $1`,
    [lapsed.id],
  )
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_sync_session_state_trigger`)
  await pool.query(`ALTER TABLE reservations ENABLE TRIGGER reservations_enforce_capacity_trigger`)
  await pool.query(`UPDATE sessions SET state = 'full' WHERE id = $1`, [shape.id])
  const callsBeforeShape = resendCalls
  const shapeEventId = `evt_hist_forme26_${stamp}`
  eventIds.push(shapeEventId)
  await processStripeEvent(payload, {
    id: shapeEventId,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_forme_26_${stamp}`,
        object: 'checkout.session',
        amount_total: 7000,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: 'pi_3UlsvjKReb5uY4GD1KhT7DRS',
        metadata: { reservationId: String(lapsed.id) },
      },
    },
  } as never)
  const shapeAfter = await payload.findByID({ collection: 'reservations', id: lapsed.id, overrideAccess: true })
  check(shapeAfter.status === 'held' && shapeAfter.paymentStatus === 'exception', 'Huit places, six prises, deux demandées : la 26 n’est pas confirmée')
  check((shapeAfter.paidCents ?? 0) === 0 && shapeAfter.stripePaymentIntentId === 'pi_3UlsvjKReb5uY4GD1KhT7DRS', 'Ce retraitement ne marque pas les 70 € encaissés')
  check(resendCalls === callsBeforeShape, 'Ce retraitement n’envoie aucun e-mail')
  await pool.query(
    `UPDATE sessions AS s
     SET manual_full = true
     WHERE s.id = $1
       AND s.state = 'full'
       AND s.capacity IS NOT NULL
       AND COALESCE((
         SELECT SUM(r.participants)
         FROM reservations r
         WHERE r.session_id = s.id
           AND (
             r.status = 'confirmed'
             OR (r.status = 'held' AND r.held_until IS NOT NULL AND r.held_until > NOW())
           )
       ), 0) < s.capacity`,
    [shape.id],
  )
  await pool.query(
    `UPDATE _sessions_v
     SET version_manual_full = true, version_state = 'full'
     WHERE parent_id = $1 AND latest = true`,
    [shape.id],
  )
  await pool.query(`UPDATE reservations SET status = 'cancelled' WHERE id = $1`, [created[created.length - 2]])
  const locked = await pool.query(
    `SELECT state::text AS state, manual_full FROM sessions WHERE id = $1`,
    [shape.id],
  )
  check(
    locked.rows[0]?.state === 'full' && locked.rows[0]?.manual_full === true,
    'Une séance complète sous la capacité reste fermée après une annulation',
  )
  lines.push('Forme production : capacité 8, 6 places prises, retenue de 2 échue : non confirmée. Fermeture manuelle : une annulation ne rouvre pas.')

  check(resendCalls === 2, `Le rattrapage de la 20 doit faire exactement deux envois simulés (${resendCalls})`)

  const mailSession = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshopId,
      startsAt: '2099-08-02T13:00:00.000Z',
      endsAt: '2099-08-02T16:00:00.000Z',
      capacity: 4,
      state: 'scheduled',
      _status: 'published',
    },
  })
  extraSessionIds.push(mailSession.id)
  const refusedMail = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: mailSession.id,
      firstName: 'Courrier',
      lastName: 'Refuse',
      email: 'client@example.com',
      participants: 1,
      status: 'confirmed',
      origin: 'online',
      paymentMode: 'full',
      paymentStatus: 'paid',
      totalCents: 6000,
      paidCents: 6000,
      balanceCents: 0,
      giftCents: 0,
      customerEmailSent: false,
      staffEmailSent: false,
      stripeCheckoutSessionId: `cs_hist_refus_${stamp}`,
      stripePaymentIntentId: `pi_hist_refus_${stamp}`,
    },
  })
  created.push(refusedMail.id)
  const refusedEventId = `evt_hist_refus_${stamp}`
  const refusedEvent = {
    id: refusedEventId,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_hist_refus_${stamp}`,
        object: 'checkout.session',
        amount_total: 6000,
        currency: 'eur',
        payment_status: 'paid',
        status: 'complete',
        payment_intent: `pi_hist_refus_${stamp}`,
        metadata: { reservationId: String(refusedMail.id) },
      },
    },
  }
  const beforeRefused = resendCalls
  const refusedResult = await processStripeEvent(payload, refusedEvent as never)
  const refusedAfter = await payload.findByID({ collection: 'reservations', id: refusedMail.id, overrideAccess: true })
  const refusedRow = await pool.query(
    `SELECT succeeded_at IS NOT NULL AS done FROM stripe_webhook_events WHERE event_id = $1`,
    [refusedEventId],
  )
  check(Boolean(refusedResult && typeof refusedResult === 'object' && 'emailStillMissing' in refusedResult && refusedResult.emailStillMissing), 'Un courrier refusé reste signalé manquant')
  check(refusedAfter.status === 'confirmed' && refusedAfter.paidCents === 6000, 'Un courrier refusé ne réécrit pas le paiement')
  check(refusedAfter.customerEmailSent !== true, 'Un courrier refusé n’est pas marqué envoyé')
  check(refusedRow.rows[0]?.done !== true, 'Un courrier refusé ne marque pas l’événement comme réussi')
  const refusedAgain = await processStripeEvent(payload, refusedEvent as never)
  check(!('duplicate' in refusedAgain) || refusedAgain.duplicate !== true, 'Le même événement peut être retenté tant que le courrier manque')
  check(resendCalls > beforeRefused, 'Le refus a bien tenté un envoi')
  lines.push('Courrier refusé : paiement inchangé, e-mail non marqué, événement encore retentable.')
  check(process.env.RESERVATION_REVIEW_NOTIFY !== 'true', 'La notification à Marie reste éteinte')

  const stored = await pool.query(
    `SELECT event_id, succeeded_at IS NOT NULL AS done FROM stripe_webhook_events WHERE event_id = ANY($1::varchar[])`,
    [eventIds],
  )
  check(stored.rows.length === eventIds.length && stored.rows.every((row) => row.done === true), 'Les événements traités sont marqués après succès, pas avant')
  eventIds.push(refusedEventId)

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

console.log('Neuf paiements retraités en local. Seule la référence 20 rattrape ses e-mails. La 26 n’est pas confirmée.')
process.exit(0)
