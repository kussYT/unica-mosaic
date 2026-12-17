/**
 * Vingt scénarios cartes cadeaux / Stripe.
 * Branche qa/gift-stripe, commit dbdf80a.
 * Aucune clé sk_test_ : Checkout simulé, aucun appel Stripe.
 * Aucune clé test Resend : e-mail simulé, destinataire jamais contacté.
 * Aucune écriture base, aucune production.
 */
import { buildGiftCardPdf } from '../src/lib/gift-card-pdf.ts'
import { cardMatchesWorkshop } from '../src/lib/gift-card-quote.ts'
import { createManualGiftCard, quoteGiftCardForSession } from '../src/lib/gift-card-admin.ts'
import { sendGiftCardEmails } from '../src/lib/gift-card-mail.ts'
import {
  createGiftCardPurchase,
  fulfillGiftCardCheckout,
  giftExpiresAt,
  isGiftCardCheckoutSession,
  releaseGiftCardHold,
  reserveGiftCardAmount,
  confirmGiftCardRedemption,
} from '../src/lib/gift-cards.ts'
import { createCheckoutBooking, settlementForStripeAmount } from '../src/lib/booking.ts'
import { processStripeEvent } from '../src/lib/stripe-fulfillment.ts'

delete process.env.STRIPE_SECRET_KEY
delete process.env.RESEND_API_KEY
delete process.env.DATABASE_URL
delete process.env.DATABASE_URI

const failures: string[] = []
const pending: string[] = []
const passed: string[] = []

const assert = (condition: boolean, message: string) => {
  if (!condition) throw new Error(message)
}

type Row = Record<string, unknown>
type SqlCard = {
  id: number
  code: string
  status: string
  balance_cents: number
  expires_at: string | null
  initial_cents: number
}
type SqlHold = {
  id: string
  gift_card_id: number
  cents: number
  reservation_id: number | null
  status: string
}
type SqlReservation = {
  id: number
  total_cents: number
  paid_cents: number
  gift_cents: number
  balance_cents: number
}

const sqlCards: SqlCard[] = []
const sqlHolds: SqlHold[] = []
const sqlReservations: SqlReservation[] = []
const sqlRedemptions: Array<{ parent: number; order: number }> = []
const webhookEvents = new Map<string, { succeeded_at: string | null }>()

let lock: Promise<void> = Promise.resolve()

const query = async (text: string, params: unknown[] = []) => {
  const sql = text.replace(/\s+/g, ' ').trim()
  if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] as Row[], rowCount: 0 }
  if (sql.includes('pg_advisory_lock') || sql.includes('pg_advisory_unlock')) return { rows: [{}], rowCount: 1 }

  if (sql.startsWith('INSERT INTO stripe_webhook_events')) {
    const id = String(params[0])
    if (webhookEvents.has(id)) return { rows: [] as Row[], rowCount: 0 }
    webhookEvents.set(id, { succeeded_at: null })
    return { rows: [{ event_id: id }], rowCount: 1 }
  }
  if (sql.startsWith('SELECT succeeded_at FROM stripe_webhook_events')) {
    const event = webhookEvents.get(String(params[0]))
    return { rows: event ? [{ succeeded_at: event.succeeded_at }] : [], rowCount: event ? 1 : 0 }
  }
  if (sql.startsWith('UPDATE stripe_webhook_events')) {
    const event = webhookEvents.get(String(params[0]))
    if (event && !event.succeeded_at) event.succeeded_at = new Date().toISOString()
    return { rows: [], rowCount: event ? 1 : 0 }
  }

  if (sql.startsWith('SELECT id, status, balance_cents, expires_at FROM gift_cards')) {
    const codes = params[0] as string[]
    const rows = sqlCards.filter((card) => codes.includes(card.code))
    return { rows, rowCount: rows.length }
  }
  if (sql.startsWith('SELECT COALESCE(SUM(cents), 0) AS held')) {
    const held = sqlHolds
      .filter((hold) => hold.gift_card_id === Number(params[0]) && hold.status === 'reserved')
      .reduce((sum, hold) => sum + hold.cents, 0)
    return { rows: [{ held }], rowCount: 1 }
  }
  if (sql.startsWith('INSERT INTO gift_card_holds')) {
    sqlHolds.push({
      id: String(params[0]),
      gift_card_id: Number(params[1]),
      cents: Number(params[2]),
      reservation_id: params[3] == null ? null : Number(params[3]),
      status: 'reserved',
    })
    return { rows: [], rowCount: 1 }
  }
  if (sql.startsWith('SELECT id, gift_card_id, cents, reservation_id, status FROM gift_card_holds')) {
    const rows = sqlHolds.filter((hold) => hold.id === String(params[0]))
    return { rows, rowCount: rows.length }
  }
  if (sql.startsWith('SELECT id, status, balance_cents, expires_at, initial_cents FROM gift_cards')) {
    const rows = sqlCards.filter((card) => card.id === Number(params[0]))
    return { rows, rowCount: rows.length }
  }
  if (sql.startsWith('UPDATE gift_cards SET balance_cents')) {
    const card = sqlCards.find((item) => item.id === Number(params[0]))
    if (card) {
      card.balance_cents = Number(params[1])
      card.status = String(params[2])
    }
    return { rows: [], rowCount: card ? 1 : 0 }
  }
  if (sql.startsWith('SELECT COALESCE(MAX(_order)')) {
    const parent = Number(params[0])
    const next = sqlRedemptions.filter((row) => row.parent === parent).reduce((max, row) => Math.max(max, row.order), -1) + 1
    return { rows: [{ next_order: next }], rowCount: 1 }
  }
  if (sql.startsWith('INSERT INTO gift_cards_redemptions')) {
    sqlRedemptions.push({ parent: Number(params[2]), order: Number(params[1]) })
    return { rows: [], rowCount: 1 }
  }
  if (sql.startsWith('SELECT id, total_cents, paid_cents, gift_cents FROM reservations')) {
    const rows = sqlReservations.filter((row) => row.id === Number(params[0]))
    return { rows, rowCount: rows.length }
  }
  if (sql.startsWith('UPDATE reservations SET gift_cents')) {
    const reservation = sqlReservations.find((row) => row.id === Number(params[0]))
    if (reservation) {
      reservation.gift_cents = Number(params[1])
      reservation.balance_cents = Number(params[2])
    }
    return { rows: [], rowCount: reservation ? 1 : 0 }
  }
  if (sql.startsWith('UPDATE gift_card_holds SET status = \'consumed\'')) {
    const hold = sqlHolds.find((item) => item.id === String(params[0]) && item.status === 'reserved')
    if (hold) hold.status = 'consumed'
    return { rows: [], rowCount: hold ? 1 : 0 }
  }
  if (sql.startsWith('UPDATE gift_card_holds SET status = \'released\'')) {
    const hold = sqlHolds.find((item) => item.id === String(params[0]) && item.status === 'reserved')
    if (!hold) return { rows: [], rowCount: 0 }
    hold.status = 'released'
    return { rows: [{ id: hold.id, gift_card_id: hold.gift_card_id }], rowCount: 1 }
  }
  if (sql.includes('gift_') || sql.includes('reservations')) {
    throw new Error(`SQL non reconnu : ${sql.slice(0, 140)}`)
  }
  return { rows: [] as Row[], rowCount: 0 }
}

const pool = {
  query,
  connect: async () => {
    const previous = lock
    let release!: () => void
    lock = new Promise((resolve) => {
      release = resolve
    })
    await previous
    let open = true
    return {
      query: async (text: string, params?: unknown[]) => {
        if (text === 'BEGIN') return { rows: [], rowCount: 0 }
        if (text === 'COMMIT' || text === 'ROLLBACK') {
          if (open) {
            open = false
            release()
          }
          return { rows: [], rowCount: 0 }
        }
        return query(text, params)
      },
      release: () => {
        if (open) {
          open = false
          release()
        }
      },
    }
  },
}

const sessionDoc = (id: number, state: string, capacity: number, workshopId = 2) => ({
  collection: 'sessions',
  id,
  _status: 'published',
  state,
  manualFull: false,
  startsAt: '2027-06-01T12:00:00.000Z',
  endsAt: '2027-06-01T15:00:00.000Z',
  place: 'Marly',
  capacity,
  workshop: {
    id: workshopId,
    _status: 'published',
    title: 'Atelier QA',
    slug: 'atelier-qa',
    priceCents: 6000,
    depositCents: 0,
  },
})

type Doc = Record<string, unknown> & { id?: number | string }

const matchClause = (doc: Doc, clause: Record<string, unknown>): boolean => {
  if ('and' in clause && Array.isArray(clause.and)) return clause.and.every((part) => matchClause(doc, part as Record<string, unknown>))
  if ('or' in clause && Array.isArray(clause.or)) return clause.or.some((part) => matchClause(doc, part as Record<string, unknown>))
  return Object.entries(clause).every(([field, expected]) => {
    const value = doc[field]
    if (!expected || typeof expected !== 'object') return value === expected
    const rule = expected as Record<string, unknown>
    if ('equals' in rule) return value === rule.equals
    if ('not_equals' in rule) return value !== rule.not_equals
    if ('in' in rule && Array.isArray(rule.in)) return rule.in.map(String).includes(String(value))
    if ('greater_than' in rule) return String(value) > String(rule.greater_than)
    if ('less_than_equal' in rule) return String(value) <= String(rule.less_than_equal)
    return true
  })
}

const documents = (seed: Doc[] = []) => {
  const docs = [...seed]
  let nextId = 100
  const api = {
    docs,
    config: { secret: 'qa-gift-stripe-local' },
    db: { pool },
    find: async ({ collection, where }: { collection: string; where?: Record<string, unknown> }) => {
      const rows = docs.filter((doc) => doc.collection === collection)
      const matched = where ? rows.filter((doc) => matchClause(doc, where)) : rows
      return { docs: matched }
    },
    findByID: async ({ collection, id }: { collection: string; id: number | string }) =>
      docs.find((doc) => doc.collection === collection && String(doc.id) === String(id)) || null,
    create: async ({ collection, data }: { collection: string; data: Doc }) => {
      const doc = { ...data, id: data.id ?? nextId++, collection }
      docs.push(doc)
      return doc
    },
    update: async ({ collection, id, data }: { collection: string; id: number | string; data: Doc }) => {
      const doc = docs.find((item) => item.collection === collection && String(item.id) === String(id))
      if (!doc) throw new Error(`introuvable ${collection} ${id}`)
      Object.assign(doc, data)
      return doc
    },
    findGlobal: async ({ slug }: { slug: string }) => {
      if (slug === 'gift-shop') return { enabled: true, amounts: [{ cents: 2000 }, { cents: 4700 }] }
      if (slug === 'reglages-reservation') return { onlineFullEnabled: true, depositEnabled: false, onSiteEnabled: false }
      return {}
    },
  }
  return api
}

const buyer = {
  theme: 'adults' as const,
  buyerName: 'QA UNICA',
  fromName: 'QA UNICA',
  deliveryEmail: 'qa.local@example.test',
}

const simulatedSession = (id: string) => async () => ({
  id,
  url: `https://checkout.stripe.com/c/pay/${id}`,
  expires_at: Math.floor(Date.now() / 1000) + 1800,
})

const addSqlCard = (card: SqlCard) => {
  sqlCards.push(card)
  return card
}

const addReservation = (id: number, total: number) => {
  const row = { id, total_cents: total, paid_cents: 0, gift_cents: 0, balance_cents: total }
  sqlReservations.push(row)
  return row
}

const note = (title: string) => {
  passed.push(title)
  console.log(`passé — ${title}`)
}

const wait = (title: string, reason: string) => {
  pending.push(`${title} — ${reason}`)
  console.log(`en attente d'intégration — ${title} — ${reason}`)
}

const run = async (title: string, body: () => Promise<void>) => {
  try {
    await body()
    note(title)
  } catch (error) {
    failures.push(`${title} : ${error instanceof Error ? error.message : String(error)}`)
  }
}

console.log('Mode test Stripe réel : non exécuté (aucune clé sk_test_ dans l’environnement ni dans web/.env).')
console.log('E-mail : simulé. Aucune clé test Resend. Aucun envoi vers mariusfranck20@gmail.com.')

await run('01 réservation classique', async () => {
  const payload = documents([sessionDoc(33, 'open', 8)])
  let unit = 0
  let purpose = ''
  const created = await createCheckoutBooking(
    payload as never,
    {
      sessionId: 33,
      firstName: 'Camille',
      lastName: 'Martin',
      email: 'camille.martin@example.test',
      participants: 1,
      paymentChoice: 'full',
    },
    {
      origin: 'http://127.0.0.1:3000',
      createSession: async (params) => {
        unit = params.line_items?.[0]?.price_data?.unit_amount || 0
        purpose = params.metadata?.purpose || ''
        return simulatedSession('cs_test_reservation_classique')()
      },
    },
  )
  assert(created.checkoutSessionId === 'cs_test_reservation_classique', 'Session de réservation simulée')
  assert(unit === 6000, 'Réservation classique : 60 €, tarif déjà en base de test')
  assert(purpose === '', 'La réservation n’est pas une carte cadeau')
  assert(created.quote.balanceAfterCents === 0, 'Paiement intégral : rien à payer ensuite')
  const settlement = settlementForStripeAmount({ paymentMode: 'full', totalCents: 6000, depositCents: 0 }, 6000)
  assert(settlement?.balanceCents === 0 && settlement.paidCents === 6000, 'Règlement intégral accepté')
  const ignored = await fulfillGiftCardCheckout(payload as never, {
    id: created.checkoutSessionId,
    payment_status: 'paid',
    metadata: { reservationId: String(created.reservationId) },
  })
  assert('ignored' in ignored && ignored.ignored === true, 'Le webhook carte ignore une réservation classique')
})

await run('02 achat atelier', async () => {
  const payload = documents([{ collection: 'workshops', id: 2, priceCents: 6000, slug: 'atelier-qa' }])
  let name = ''
  let amount = 0
  const created = await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'workshop', workshopId: 2, amountCents: 100, theme: 'kids' },
    {
      origin: 'http://127.0.0.1:3000',
      createSession: async (params) => {
        name = params.line_items?.[0]?.price_data?.product_data?.name || ''
        amount = params.line_items?.[0]?.price_data?.unit_amount || 0
        assert(params.metadata?.purpose === 'gift-card', 'purpose carte')
        return simulatedSession('cs_test_atelier')()
      },
    },
  )
  assert(created.checkoutUrl.includes('cs_test_atelier'), 'URL Checkout simulée')
  assert(amount === 6000 && name.includes('enfants'), 'Carte atelier au tarif de l’atelier')
  const card = payload.docs.find((doc) => doc.collection === 'gift-cards')
  assert(card?.kind === 'workshop' && card.workshop === 2 && card.status === 'pending', 'Carte atelier en attente de paiement')
})

await run('03 montant 20 €', async () => {
  const payload = documents()
  let amount = 0
  await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 2000 },
    {
      origin: 'http://127.0.0.1:3000',
      createSession: async (params) => {
        amount = params.line_items?.[0]?.price_data?.unit_amount || 0
        return simulatedSession('cs_test_20')()
      },
    },
  )
  assert(amount === 2000, '20 € transmis à Checkout simulé')
})

await run('04 montant 47 €', async () => {
  const payload = documents()
  let amount = 0
  await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 4700 },
    {
      origin: 'http://127.0.0.1:3000',
      createSession: async (params) => {
        amount = params.line_items?.[0]?.price_data?.unit_amount || 0
        return simulatedSession('cs_test_47')()
      },
    },
  )
  assert(amount === 4700, '47 € transmis à Checkout simulé')
})

await run('05 refus sous 20 € hors liste', async () => {
  const payload = documents()
  const message = await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 1900 },
    { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
  ).then(
    () => '',
    (error: Error) => error.message,
  )
  assert(message.includes('minimum'), '1 900 centimes refusé : sous le minimum de 20 €')
  assert(payload.docs.filter((doc) => doc.collection === 'gift-cards').length === 0, 'Aucune carte créée')
})

await run('05 bis refus sous 20 € même si le montant est publié', async () => {
  const payload = documents()
  payload.findGlobal = async ({ slug }: { slug: string }) => {
    if (slug === 'gift-shop') return { enabled: true, minimumCents: 2000, amounts: [{ cents: 1500 }] }
    return {}
  }
  const message = await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 1500 },
    { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
  ).then(
    () => '',
    (error: Error) => error.message,
  )
  assert(message.includes('minimum'), 'Un raccourci sous 20 € ne passe pas')
})

await run('04 bis montant libre 47 € hors liste publiée', async () => {
  const payload = documents()
  payload.findGlobal = async ({ slug }: { slug: string }) => {
    if (slug === 'gift-shop') return { enabled: true, minimumCents: 2000, amounts: [{ cents: 3000 }] }
    return {}
  }
  let amount = 0
  await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 4700 },
    {
      origin: 'http://127.0.0.1:3000',
      createSession: async (params) => {
        amount = params.line_items?.[0]?.price_data?.unit_amount || 0
        return simulatedSession('cs_test_47_libre')()
      },
    },
  )
  assert(amount === 4700, '47 € hors raccourci est encaissé')
})

await run('06 paiement échoué', async () => {
  const payload = documents()
  const message = await createGiftCardPurchase(
    payload as never,
    { ...buyer, kind: 'amount', amountCents: 2000 },
    { createSession: async () => { throw new Error('carte refusée') } },
  ).then(
    () => '',
    (error: Error) => error.message,
  )
  const card = payload.docs.find((doc) => doc.collection === 'gift-cards')
  assert(message === 'carte refusée' && card?.status === 'cancelled', 'Échec de création Checkout : carte annulée')

  const pendingCard = {
    id: 61,
    collection: 'gift-cards',
    status: 'pending',
    initialCents: 2000,
    balanceCents: 2000,
    stripeCheckoutSessionId: 'cs_test_unpaid',
  }
  payload.docs.push(pendingCard)
  const unpaid = await fulfillGiftCardCheckout(payload as never, {
    id: 'cs_test_unpaid',
    payment_status: 'unpaid',
    metadata: { purpose: 'gift-card', giftCardId: '61' },
  })
  assert('pending' in unpaid && unpaid.pending === true && pendingCard.status === 'pending', 'Webhook impayé : carte toujours pending')

  const failed = await processStripeEvent(payload as never, {
    id: 'evt_test_failed',
    type: 'checkout.session.async_payment_failed',
    data: {
      object: {
        id: 'cs_test_unpaid',
        payment_status: 'unpaid',
        metadata: { purpose: 'gift-card', giftCardId: '61' },
      },
    },
  } as never)
  assert(failed && typeof failed === 'object' && 'cancelled' in failed && pendingCard.status === 'cancelled', 'Paiement asynchrone échoué : carte annulée')
})

await run('07 webhook', async () => {
  const payload = documents([{
    id: 70,
    collection: 'gift-cards',
    status: 'pending',
    initialCents: 2000,
    balanceCents: 2000,
  }])
  const result = await processStripeEvent(payload as never, {
    id: 'evt_test_paid',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_paid',
        payment_status: 'paid',
        payment_intent: 'pi_test_paid',
        metadata: { purpose: 'gift-card', giftCardId: '70' },
      },
    },
  } as never)
  const card = payload.docs.find((doc) => doc.id === 70)
  assert(result && typeof result === 'object' && 'activated' in result, 'Première livraison active la carte')
  assert(card?.status === 'active' && card.stripePaymentIntentId === 'pi_test_paid', 'Carte active, intention enregistrée')
  assert(!isGiftCardCheckoutSession({ metadata: { reservationId: '1' } }), 'Une réservation n’emprunte pas cette branche')
})

await run('08 webhook deux fois', async () => {
  const payload = documents([{
    id: 80,
    collection: 'gift-cards',
    status: 'pending',
    initialCents: 4700,
    balanceCents: 4700,
  }])
  const event = {
    id: 'evt_test_twice',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_twice',
        payment_status: 'paid',
        payment_intent: 'pi_test_twice',
        metadata: { purpose: 'gift-card', giftCardId: '80' },
      },
    },
  }
  const first = await processStripeEvent(payload as never, event as never)
  const second = await processStripeEvent(payload as never, event as never)
  assert(first && typeof first === 'object' && 'activated' in first, 'Premier événement actif')
  assert(second && typeof second === 'object' && 'duplicate' in second && second.duplicate === true, 'Second événement ignoré')
  assert(payload.docs.filter((doc) => doc.id === 80 && doc.status === 'active').length === 1, 'Une seule carte active')
})

await run('09 PDF', async () => {
  const bytes = await buildGiftCardPdf({
    theme: 'adults',
    fromName: 'QA UNICA',
    recipientName: 'Camille',
    offer: '47 €',
    expiresOn: '',
    code: 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345',
  })
  const header = Buffer.from(bytes.subarray(0, 5)).toString('utf8')
  assert(header === '%PDF-' && bytes.byteLength > 1000, 'PDF composé sur le fond officiel')
})

await run('10 e-mail simulé', async () => {
  assert(!process.env.RESEND_API_KEY, 'Pas de clé Resend pendant le scénario')
  process.env.DATABASE_URL = 'postgres://127.0.0.1:9/qa_gift_stripe_absent'
  const deliveries = await sendGiftCardEmails(
    {
      code: 'CODE-SIMULE-NE-PAS-ENVOYER',
      theme: 'kids',
      kind: 'amount',
      amountCents: 2000,
      buyerName: 'QA',
      buyerEmail: 'qa.local@example.test',
      fromName: 'QA',
      deliveryEmail: 'qa.local@example.test',
    },
    { kinds: ['buyer'] },
  )
  assert(deliveries.length === 1 && deliveries[0]?.status === 'failed' && deliveries[0]?.resendId === '', 'Aucun identifiant Resend')
  assert(deliveries[0]?.detail.includes('RESEND_API_KEY') === true, 'L’échec cite la clé absente')
  assert(!deliveries.some((row) => row.recipient.includes('mariusfranck20')), 'L’adresse de test n’est pas un destinataire')
  delete process.env.DATABASE_URL
})

await run('11 couverture totale', async () => {
  addSqlCard({ id: 110, code: 'TOTAL110', status: 'active', balance_cents: 6000, expires_at: null, initial_cents: 6000 })
  const reservation = addReservation(110, 6000)
  const hold = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'TOTAL110', cents: 6000, reservationId: 110 })
  const spent = await confirmGiftCardRedemption({ db: { pool } } as never, { holdId: hold.holdId, note: 'couverture' })
  assert(spent.balanceCents === 0 && spent.status === 'redeemed', 'La carte couvre tout le prix')
  assert(reservation.gift_cents === 6000 && reservation.balance_cents === 0, 'La réservation n’a plus de solde')
})

await run('12 complément', async () => {
  addSqlCard({ id: 120, code: 'COMPLEM12', status: 'active', balance_cents: 2000, expires_at: null, initial_cents: 2000 })
  const reservation = addReservation(120, 7000)
  const hold = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'COMPLEM12', cents: 2000, reservationId: 120 })
  const spent = await confirmGiftCardRedemption({ db: { pool } } as never, { holdId: hold.holdId })
  assert(spent.balanceCents === 0 && reservation.gift_cents === 2000 && reservation.balance_cents === 5000, '20 € déduits, 50 € restent')
})

wait(
  '12 bis encaissement Stripe du seul complément',
  'confirmPaidReservation ne confirme que l’intégralité ou l’acompte ; un Checkout du reliquat n’est pas dans gift-cards.ts',
)

await run('13 complément échoué', async () => {
  const card = addSqlCard({ id: 130, code: 'ECHEC123', status: 'active', balance_cents: 2000, expires_at: null, initial_cents: 2000 })
  const reservation = addReservation(130, 7000)
  const hold = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'ECHEC123', cents: 2000, reservationId: 130 })
  const released = await releaseGiftCardHold({ db: { pool } } as never, hold.holdId)
  let confirmed = false
  try {
    await confirmGiftCardRedemption({ db: { pool } } as never, { holdId: hold.holdId })
    confirmed = true
  } catch {
    confirmed = false
  }
  assert(released.released === true && confirmed === false, 'Le complément abandonné ne débite pas')
  assert(card.balance_cents === 2000 && reservation.gift_cents === 0 && reservation.balance_cents === 7000, 'Soldes inchangés')
})

await run('14 solde restant', async () => {
  const card = addSqlCard({ id: 140, code: 'SOLDE123', status: 'active', balance_cents: 5000, expires_at: null, initial_cents: 5000 })
  addReservation(140, 5000)
  const hold = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'SOLDE123', cents: 2000, reservationId: 140 })
  const spent = await confirmGiftCardRedemption({ db: { pool } } as never, { holdId: hold.holdId })
  assert(spent.balanceCents === 3000 && spent.status === 'active' && card.balance_cents === 3000, 'Il reste 30 € sur la carte')
})

await run('15 atelier incompatible', async () => {
  assert(cardMatchesWorkshop('workshop', 9, 2) === false, 'La carte d’un autre atelier ne s’applique pas')
  assert(cardMatchesWorkshop('amount', null, 2) === true, 'Une carte montant reste valable')
  const payload = documents([
    sessionDoc(15, 'open', 8, 2),
    {
      id: 15,
      collection: 'gift-cards',
      code: 'AUTREATELIER',
      status: 'active',
      balanceCents: 6000,
      kind: 'workshop',
      workshop: 9,
      expiresAt: null,
    },
  ])
  const message = await quoteGiftCardForSession(payload as never, { id: 1 } as never, {
    sessionId: 15,
    code: 'AUTREATELIER',
    totalCents: 6000,
    paidCents: 0,
    manualGiftCents: 0,
    rateKey: 'qa-incompatible',
  }).then(
    () => '',
    (error: Error) => error.message,
  )
  assert(message.includes('autre atelier'), 'Le devis refuse la carte d’un autre atelier')
})

await run('16 concurrence', async () => {
  addSqlCard({ id: 160, code: 'COURSE123', status: 'active', balance_cents: 2000, expires_at: null, initial_cents: 2000 })
  const results = await Promise.all([
    reserveGiftCardAmount({ db: { pool } } as never, { code: 'COURSE123', cents: 2000, reservationId: 161 }).then(
      (hold) => hold.holdId,
      () => null,
    ),
    reserveGiftCardAmount({ db: { pool } } as never, { code: 'COURSE123', cents: 2000, reservationId: 162 }).then(
      (hold) => hold.holdId,
      () => null,
    ),
  ])
  assert(results.filter(Boolean).length === 1, 'Une seule des deux retenues simultanées aboutit')
  assert(sqlHolds.filter((hold) => hold.gift_card_id === 160 && hold.status === 'reserved').length === 1, 'Une retenue ouverte')
})

await run('17 séance complète', async () => {
  const payload = documents([sessionDoc(17, 'full', 8)])
  const message = await createCheckoutBooking(
    payload as never,
    {
      sessionId: 17,
      firstName: 'Camille',
      lastName: 'Martin',
      email: 'camille.martin@example.test',
      participants: 1,
      paymentChoice: 'full',
    },
    { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
  ).then(
    () => '',
    (error: Error) => error.message,
  )
  assert(message.includes('complète') || message.includes('annulée'), 'Séance complète : pas de Checkout')
  assert(!payload.docs.some((doc) => doc.collection === 'reservations'), 'Aucune retenue créée')
})

await run('18 carte manuelle', async () => {
  const payload = documents()
  payload.findGlobal = async ({ slug }: { slug: string }) => {
    if (slug === 'gift-shop') return { enabled: true, validityMonths: 6, amounts: [{ cents: 2000 }, { cents: 4700 }] }
    if (slug === 'reglages-reservation') return { onlineFullEnabled: true, depositEnabled: false, onSiteEnabled: false }
    return {}
  }
  const form = new FormData()
  form.set('entry', 'counter')
  form.set('theme', 'adults')
  form.set('kind', 'amount')
  form.set('amount', '47')
  form.set('buyerName', 'Comptoir')
  form.set('fromName', 'UNICA')
  await createManualGiftCard(payload as never, { id: 1 } as never, form)
  const card = payload.docs.find((doc) => doc.collection === 'gift-cards')
  assert(card?.origin === 'manual' && card.status === 'active' && card.initialCents === 4700, 'Carte de comptoir active, 47 €')
  assert(typeof card?.code === 'string' && String(card.code).replace(/-/g, '').length === 28, 'Code généré de 28 signes')
  const bought = new Date(String(card?.purchasedAt))
  assert(card?.expiresAt === giftExpiresAt(bought, 6), 'Comptoir sans date saisie : 6 mois du réglage')
})

await run('19 ancien code d’au moins 8 signes', async () => {
  const payload = documents([{
    id: 190,
    collection: 'gift-cards',
    code: 'ANCIEN88',
    status: 'active',
    balanceCents: 2000,
    expiresAt: null,
    theme: 'adults',
    kind: 'amount',
  }])
  const { verifyGiftCardCode } = await import('../src/lib/gift-cards.ts')
  const found = await verifyGiftCardCode(payload as never, { code: 'ancien88' })
  assert(found.ok === true && found.balanceCents === 2000, 'Un code déjà émis de 8 signes est reconnu')
  const form = new FormData()
  form.set('entry', 'already-sold')
  form.set('theme', 'kids')
  form.set('kind', 'amount')
  form.set('amount', '20')
  form.set('buyerName', 'Ancien')
  form.set('fromName', 'UNICA')
  form.set('code', 'DEJAEMIS')
  const manual = documents()
  manual.findGlobal = async ({ slug }: { slug: string }) => {
    if (slug === 'gift-shop') return { enabled: true, validityMonths: 6, amounts: [] }
    return {}
  }
  await createManualGiftCard(manual as never, { id: 1 } as never, form)
  const stored = manual.docs.find((doc) => doc.collection === 'gift-cards')
  assert(stored?.code === 'DEJAEMIS' && stored.origin === 'manual', 'Le code déjà imprimé n’est pas régénéré')
  const bought = new Date(String(stored?.purchasedAt))
  assert(stored?.expiresAt === giftExpiresAt(bought, 6), 'Carte déjà vendue sans date saisie : 6 mois du réglage')
})

await run('20 annulation de retenue', async () => {
  const card = addSqlCard({ id: 200, code: 'LIBERE12', status: 'active', balance_cents: 4700, expires_at: null, initial_cents: 4700 })
  const hold = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'LIBERE12', cents: 2000 })
  assert(card.balance_cents === 4700, 'La retenue ne débite pas')
  const released = await releaseGiftCardHold({ db: { pool } } as never, hold.holdId)
  const again = await releaseGiftCardHold({ db: { pool } } as never, hold.holdId)
  assert(released.released === true && again.released === false, 'Annulation une fois')
  const reused = await reserveGiftCardAmount({ db: { pool } } as never, { code: 'LIBERE12', cents: 4700 })
  assert(Boolean(reused.holdId), 'Le montant libéré peut être repris')
})

wait(
  '20 bis expiration automatique d’une retenue de carte',
  'gift_card_holds n’a pas de date d’expiration ni de fonction d’expiration dans gift-cards.ts',
)

console.log(`\nPassés : ${passed.length}. En attente d'intégration : ${pending.length}. Échecs : ${failures.length}.`)
for (const line of pending) console.log(`  attente — ${line}`)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Scénarios cartes cadeaux Stripe : simulation terminée, exit 0')
