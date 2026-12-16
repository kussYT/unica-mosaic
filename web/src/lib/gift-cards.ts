import { randomUUID } from 'node:crypto'
import type { Payload } from 'payload'
import type Stripe from 'stripe'

import { remainderAfterGift } from '@/lib/gift'
import {
  canConsume,
  canReserve,
  cardIsExpired,
  consumeVerifyAttempt,
  VERIFY_WINDOW_MS,
} from '@/lib/gift-card-ledger'
import { normalizeGiftCardCode } from '@/lib/gift-card-code'
import { getStripe, siteUrl } from '@/lib/stripe'

/**
 * API serveur des cartes cadeaux.
 * Le bon cadeau d’une réservation (`giftCents`) reste un autre objet.
 * Un remboursement de réservation ne recrédite pas la carte.
 *
 * - createGiftCardPurchase : intention Stripe, carte `pending`
 * - fulfillGiftCardCheckout : passage `active` après paiement, idempotent
 * - cancelGiftCardCheckout : paiement abandonné, sans débit
 * - verifyGiftCardCode : un code, jamais une liste
 * - reserveGiftCardAmount : retient un montant sans le consommer
 * - confirmGiftCardRedemption : débit atomique + ligne d’utilisation
 * - releaseGiftCardHold : annule la retenue si le paiement de réservation n’aboutit pas
 */

export const GIFT_CARD_PURPOSE = 'gift-card'
export const GIFT_CARD_SUCCESS_PATH = '/cartes-cadeaux/retour/'
export const GIFT_CARD_CANCEL_PATH = '/cartes-cadeaux/annulation/?session_id={CHECKOUT_SESSION_ID}'

const UNAVAILABLE = 'Carte indisponible pour ce montant.'
const SHOP_CLOSED = 'La vente des cartes cadeaux n’est pas ouverte.'
const AMOUNT_REFUSED = 'Ce montant n’est pas proposé.'
const WORKSHOP_UNAVAILABLE = 'Cet atelier n’est pas proposé en carte cadeau.'

/** Minimum du montant libre tant que le réglage n’est pas saisi. */
export const DEFAULT_GIFT_MINIMUM_CENTS = 2000

/** Raccourcis affichés. Ils ne limitent pas la saisie libre. */
export const DEFAULT_GIFT_SHORTCUTS_CENTS = [3000, 5000, 7500, 10000]

/** Alias utilisés par la page d’achat. */
export const GIFT_MINIMUM_CENTS = DEFAULT_GIFT_MINIMUM_CENTS
export const GIFT_AMOUNT_SHORTCUTS_CENTS = DEFAULT_GIFT_SHORTCUTS_CENTS

const verifyBuckets = new Map<string, { start: number; count: number }>()

type QueryResult = { rows: Array<Record<string, unknown>>; rowCount?: number | null }
type Queryable = { query: (text: string, params?: unknown[]) => Promise<QueryResult> }
type Pool = Queryable & { connect: () => Promise<Queryable & { release: () => void }> }

type GiftCardDoc = {
  id: number | string
  code?: string | null
  theme?: 'kids' | 'adults' | null
  kind?: 'workshop' | 'amount' | null
  workshop?: number | string | { id?: number | string } | null
  initialCents?: number | null
  balanceCents?: number | null
  status?: string | null
  origin?: string | null
  expiresAt?: string | null
  stripeCheckoutSessionId?: string | null
  deliveryEmail?: string | null
  buyerEmail?: string | null
}

type GiftShopDoc = {
  enabled?: boolean | null
  homeHighlight?: boolean | null
  minimumCents?: number | null
  amounts?: Array<{ cents?: number | null }> | null
  validityMonths?: number | null
  validity?: string | null
  howToUse?: string | null
}

type CheckoutSession = {
  id: string
  url?: string | null
  expires_at?: number | null
  payment_status?: string | null
  payment_intent?: string | { id?: string | null } | null
  metadata?: Record<string, string> | null
}

export type GiftCardPurchaseInput = {
  theme: 'kids' | 'adults'
  kind: 'workshop' | 'amount'
  workshopId?: number | string | null
  amountCents: number
  buyerName: string
  buyerEmail?: string
  recipientName?: string
  fromName: string
  deliveryEmail: string
  message?: string
}

const asInt = (value: unknown) => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return Number(value)
  return null
}

export function giftMinimumCents(value: unknown) {
  const parsed = asInt(value)
  if (parsed !== null && parsed > 0) return parsed
  return DEFAULT_GIFT_MINIMUM_CENTS
}

/** Durée affichée par défaut dans Payload. Elle n’est pas imposée si le champ est vide ou à 0. */
export const DEFAULT_GIFT_VALIDITY_MONTHS = 12

/**
 * Mois réellement appliqués à une carte créée ensuite.
 * Un nombre positif est gardé. 0, vide ou invalide : aucune date d’expiration.
 */
export function giftValidityMonths(value: unknown) {
  const parsed = asInt(value)
  if (parsed !== null && parsed > 0) return parsed
  return null
}

export function giftExpiresAt(purchasedAt: Date, validityMonths: number | null) {
  if (validityMonths === null) return null
  const next = new Date(purchasedAt.getTime())
  const day = next.getUTCDate()
  next.setUTCMonth(next.getUTCMonth() + validityMonths)
  if (next.getUTCDate() < day) next.setUTCDate(0)
  return next.toISOString()
}

const eurosLabel = (cents: number) => {
  const whole = Math.trunc(cents / 100)
  const rest = Math.abs(cents % 100)
  return rest ? `${whole},${String(rest).padStart(2, '0')} €` : `${whole} €`
}

const relationId = (value: GiftCardDoc['workshop']) => {
  if (typeof value === 'number' || typeof value === 'string') return value
  if (value && typeof value === 'object' && (typeof value.id === 'number' || typeof value.id === 'string')) return value.id
  return null
}

const poolOf = (payload: Payload) => {
  const pool = (payload.db as { pool?: Pool }).pool
  if (!pool?.connect) throw new Error('Base indisponible pour le débit de la carte.')
  return pool
}

async function transaction<T>(payload: Payload, run: (db: Queryable) => Promise<T>) {
  const client = await poolOf(payload).connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

const cms = (payload: Payload) =>
  payload as unknown as {
    find: (args: Record<string, unknown>) => Promise<{ docs: GiftCardDoc[] }>
    findByID: (args: Record<string, unknown>) => Promise<GiftCardDoc>
    create: (args: Record<string, unknown>) => Promise<GiftCardDoc>
    update: (args: Record<string, unknown>) => Promise<GiftCardDoc>
    findGlobal: (args: Record<string, unknown>) => Promise<GiftShopDoc>
  }

export function isGiftCardCheckoutSession(session: { metadata?: Record<string, string> | null }) {
  return session.metadata?.purpose === GIFT_CARD_PURPOSE
}

/** Un courrier déjà marqué envoyé ne repart pas au webhook suivant. */
export function giftCardMailAlreadySent(deliveries: unknown) {
  return Array.isArray(deliveries) && deliveries.some((line) => line && typeof line === 'object' && (line as { status?: string }).status === 'sent')
}

async function readShop(payload: Payload): Promise<GiftShopDoc> {
  try {
    const doc = await cms(payload).findGlobal({ slug: 'gift-shop', overrideAccess: true })
    return (doc || {}) as GiftShopDoc
  } catch {
    return {}
  }
}

async function findCardById(payload: Payload, id: number | string) {
  const doc = await cms(payload)
    .findByID({ collection: 'gift-cards', id, depth: 0, overrideAccess: true })
    .catch(() => null)
  return (doc || null) as GiftCardDoc | null
}

async function findCardBySession(payload: Payload, session: CheckoutSession) {
  const hinted = session.metadata?.giftCardId
  if (hinted) {
    const byId = await findCardById(payload, hinted)
    if (byId) return byId
  }
  const found = await cms(payload).find({
    collection: 'gift-cards',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { stripeCheckoutSessionId: { equals: session.id } },
  })
  return (found.docs[0] || null) as GiftCardDoc | null
}

/** Formes acceptées : code imprimé à 28 signes, ou code saisi à la main d’au moins 8 signes. */
function codeCandidates(input: string) {
  const canonical = normalizeGiftCardCode(input || '')
  const compact = (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const values: string[] = []
  const push = (value: string) => {
    if (value && value.length <= 40 && !values.includes(value)) values.push(value)
  }
  if (canonical) {
    push(canonical)
    push(canonical.replace(/-/g, ''))
  }
  if (compact.length >= 8) push(compact)
  return values
}

async function findCardByCode(payload: Payload, code: string) {
  const found = await cms(payload).find({
    collection: 'gift-cards',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { code: { equals: code } },
  })
  return (found.docs[0] || null) as GiftCardDoc | null
}

export async function createGiftCardPurchase(
  payload: Payload,
  input: GiftCardPurchaseInput,
  {
    origin = siteUrl(),
    createSession = (params, options) => getStripe().checkout.sessions.create(params, options),
  }: {
    origin?: string
    createSession?: (
      params: Stripe.Checkout.SessionCreateParams,
      options: Stripe.RequestOptions,
    ) => Promise<CheckoutSession>
  } = {},
) {
  const settings = await readShop(payload)
  if (settings.enabled !== true) throw new Error(SHOP_CLOSED)
  if (input.theme !== 'kids' && input.theme !== 'adults') throw new Error('Choisissez l’univers de la carte.')
  if (input.kind !== 'workshop' && input.kind !== 'amount') throw new Error('Choisissez le type de carte.')
  if (input.kind === 'workshop' && !input.workshopId) throw new Error('Choisissez l’atelier couvert par la carte.')

  let amountCents = input.amountCents
  if (input.kind === 'workshop') {
    const priced = await payload.find({
      collection: 'workshops',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      where: { id: { equals: input.workshopId } },
    })
    const workshop = priced.docs[0] as { priceCents?: number | null } | undefined
    const price = asInt(workshop?.priceCents)
    if (price === null || price < 1) throw new Error(WORKSHOP_UNAVAILABLE)
    amountCents = price
  } else {
    const minimum = giftMinimumCents(settings.minimumCents)
    if (!Number.isSafeInteger(amountCents) || amountCents < minimum) {
      throw new Error(`Le montant minimum est ${eurosLabel(minimum)}.`)
    }
  }
  const email = input.deliveryEmail.trim().toLowerCase()
  const buyerEmail = (input.buyerEmail || input.deliveryEmail).trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    throw new Error('L’adresse e-mail n’est pas valide.')
  }
  const fromName = input.fromName.trim()
  const buyerName = input.buyerName.trim()
  if (!fromName || !buyerName) throw new Error('Le nom de l’acheteur et le nom à imprimer sont obligatoires.')

  const card = await cms(payload).create({
    collection: 'gift-cards',
    overrideAccess: true,
    context: { giftCardCheckout: true },
    data: {
      theme: input.theme,
      kind: input.kind,
      workshop: input.kind === 'workshop' ? input.workshopId : null,
      initialCents: amountCents,
      balanceCents: amountCents,
      buyerName,
      buyerEmail,
      recipientName: input.recipientName?.trim() || '',
      fromName,
      deliveryEmail: email,
      message: input.message?.trim() || '',
      expiresAt: null,
      status: 'pending',
      origin: 'online',
    },
  })

  try {
    const checkout = await createSession(
      {
        mode: 'payment',
        success_url: `${origin}${GIFT_CARD_SUCCESS_PATH}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}${GIFT_CARD_CANCEL_PATH}`,
        customer_email: buyerEmail,
        client_reference_id: `gift-card-${card.id}`,
        payment_method_types: ['card'],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: amountCents,
              product_data: {
                name: input.theme === 'kids' ? 'Carte cadeau UNICA — enfants' : 'Carte cadeau UNICA — adultes',
              },
            },
          },
        ],
        metadata: {
          purpose: GIFT_CARD_PURPOSE,
          giftCardId: String(card.id),
        },
        payment_intent_data: {
          metadata: {
            purpose: GIFT_CARD_PURPOSE,
            giftCardId: String(card.id),
          },
        },
      },
      { idempotencyKey: `unica-gift-card-${card.id}` },
    )
    if (!checkout.url) throw new Error('Stripe n’a pas renvoyé d’URL de paiement.')
    await cms(payload).update({
      collection: 'gift-cards',
      id: card.id,
      overrideAccess: true,
      context: { giftCardSession: true },
      data: { stripeCheckoutSessionId: checkout.id },
    })
    return { cardId: card.id, checkoutUrl: checkout.url, checkoutSessionId: checkout.id }
  } catch (error) {
    await cms(payload)
      .update({
        collection: 'gift-cards',
        id: card.id,
        overrideAccess: true,
        context: { giftCardCancel: true },
        data: { status: 'cancelled' },
      })
      .catch(() => null)
    throw error
  }
}

export async function fulfillGiftCardCheckout(payload: Payload, session: CheckoutSession) {
  if (!isGiftCardCheckoutSession(session)) return { ignored: true as const }
  const card = await findCardBySession(payload, session)
  if (!card) return { missing: true as const }
  if (card.status === 'active' || card.status === 'redeemed') {
    return { duplicate: true as const, cardId: card.id }
  }
  if (card.status !== 'pending') return { skipped: true as const, status: card.status }
  if (session.payment_status !== 'paid') return { pending: true as const, cardId: card.id }
  const initial = asInt(card.initialCents)
  if (initial === null || initial < 1) return { refused: true as const, cardId: card.id }
  const intent = session.payment_intent
  const intentId = typeof intent === 'string' ? intent : intent?.id || null
  const purchasedAt = new Date()
  const settings = await readShop(payload)
  const activated = await cms(payload).update({
    collection: 'gift-cards',
    id: card.id,
    overrideAccess: true,
    context: { giftCardActivate: true },
    data: {
      status: 'active',
      purchasedAt: purchasedAt.toISOString(),
      expiresAt: giftExpiresAt(purchasedAt, giftValidityMonths(settings.validityMonths)),
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: intentId,
      balanceCents: initial,
      initialCents: initial,
    },
  })
  return { activated: true as const, cardId: activated.id }
}

export async function cancelGiftCardCheckout(payload: Payload, session: CheckoutSession) {
  if (!isGiftCardCheckoutSession(session)) return { ignored: true as const }
  const card = await findCardBySession(payload, session)
  if (!card) return { missing: true as const }
  if (card.status !== 'pending') return { skipped: true as const, status: card.status, cardId: card.id }
  await cms(payload).update({
    collection: 'gift-cards',
    id: card.id,
    overrideAccess: true,
    context: { giftCardCancel: true },
    data: { status: 'cancelled' },
  })
  return { cancelled: true as const, cardId: card.id }
}

/** Confirme depuis l’identifiant de session, après lecture Stripe. Idempotent. */
export async function confirmGiftCardPurchase(payload: Payload, checkoutSessionId: string) {
  const session = await getStripe().checkout.sessions.retrieve(checkoutSessionId)
  if (session.payment_status === 'paid') return fulfillGiftCardCheckout(payload, session)
  if (session.status === 'expired') return cancelGiftCardCheckout(payload, session)
  return { pending: true as const }
}

const sameFailure = { ok: false as const }

export async function verifyGiftCardCode(
  payload: Payload,
  input: { code: string; callerKey?: string; now?: Date },
) {
  const codes = codeCandidates(input.code || '')
  if (!codes.length) return sameFailure
  let card: GiftCardDoc | null = null
  for (const code of codes) {
    card = await findCardByCode(payload, code)
    if (card) break
  }
  const now = input.now ?? new Date()
  const balance = asInt(card?.balanceCents)
  if (!card || card.status !== 'active' || balance === null || balance < 1 || cardIsExpired(card.expiresAt ?? null, now)) {
    return sameFailure
  }
  const open = await openHoldsCents(payload, card.id)
  return {
    ok: true as const,
    cardId: card.id,
    theme: card.theme,
    kind: card.kind,
    balanceCents: balance,
    availableCents: balance - open,
    expiresAt: card.expiresAt ?? null,
    workshopId: relationId(card.workshop),
  }
}

async function openHoldsCents(payload: Payload, cardId: number | string) {
  const pool = (payload.db as { pool?: Queryable }).pool
  if (!pool) return 0
  const result = await pool.query(
    `SELECT COALESCE(SUM(cents), 0) AS held FROM gift_card_holds WHERE gift_card_id = $1 AND status = 'reserved'`,
    [cardId],
  )
  return asInt(result.rows[0]?.held) ?? 0
}

async function rateLimitSql(payload: Payload, key: string, now: Date) {
  const pool = (payload.db as { pool?: Queryable }).pool
  if (!pool) return consumeVerifyAttempt(verifyBuckets, key, now.getTime())
  const windowStart = new Date(now.getTime() - VERIFY_WINDOW_MS)
  const result = await pool.query(
    `INSERT INTO gift_card_verify_buckets (bucket, window_start, attempts)
     VALUES ($1, $2, 1)
     ON CONFLICT (bucket) DO UPDATE
     SET attempts = CASE
           WHEN gift_card_verify_buckets.window_start < $3 THEN 1
           ELSE gift_card_verify_buckets.attempts + 1
         END,
         window_start = CASE
           WHEN gift_card_verify_buckets.window_start < $3 THEN $2
           ELSE gift_card_verify_buckets.window_start
         END
     RETURNING attempts`,
    [key, now.toISOString(), windowStart.toISOString()],
  )
  const attempts = asInt(result.rows[0]?.attempts) ?? 1
  return attempts <= 8
}

export async function verifyGiftCardCodeLimited(
  payload: Payload,
  input: { code: string; callerKey: string; now?: Date },
) {
  const now = input.now ?? new Date()
  const allowed = await rateLimitSql(payload, input.callerKey || 'anonymous', now).catch(() =>
    consumeVerifyAttempt(verifyBuckets, input.callerKey || 'anonymous', now.getTime()),
  )
  if (!allowed) return { ...sameFailure, limited: true as const }
  return verifyGiftCardCode(payload, { ...input, now })
}

function spendSnapshot(row: Record<string, unknown>) {
  const balance = asInt(row.balance_cents)
  return {
    status: String(row.status || ''),
    balanceCents: balance ?? -1,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
  }
}

export async function reserveGiftCardAmount(
  payload: Payload,
  input: { code: string; cents: number; reservationId?: number | string | null; now?: Date },
) {
  const codes = codeCandidates(input.code || '')
  if (!codes.length) throw new Error(UNAVAILABLE)
  const now = input.now ?? new Date()
  return transaction(payload, async (db) => {
    const found = await db.query(
      `SELECT id, status, balance_cents, expires_at FROM gift_cards WHERE code = ANY($1::varchar[]) FOR UPDATE`,
      [codes],
    )
    if ((found.rowCount ?? found.rows.length) !== 1) throw new Error(UNAVAILABLE)
    const row = found.rows[0]
    const held = await db.query(
      `SELECT COALESCE(SUM(cents), 0) AS held FROM gift_card_holds WHERE gift_card_id = $1 AND status = 'reserved'`,
      [row.id],
    )
    const open = asInt(held.rows[0]?.held) ?? 0
    if (!canReserve(spendSnapshot(row), open, input.cents, now)) throw new Error(UNAVAILABLE)
    const holdId = randomUUID()
    await db.query(
      `INSERT INTO gift_card_holds (id, gift_card_id, cents, reservation_id, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'reserved', $5, $5)`,
      [holdId, row.id, input.cents, input.reservationId ?? null, now.toISOString()],
    )
    const balance = asInt(row.balance_cents) ?? 0
    return { holdId, cardId: row.id, balanceCents: balance, availableCents: balance - open - input.cents }
  })
}

export async function confirmGiftCardRedemption(
  payload: Payload,
  input: { holdId: string; note?: string; now?: Date },
) {
  const now = input.now ?? new Date()
  return transaction(payload, async (db) => {
    const holds = await db.query(`SELECT id, gift_card_id, cents, reservation_id, status FROM gift_card_holds WHERE id = $1 FOR UPDATE`, [
      input.holdId,
    ])
    const hold = holds.rows[0]
    if (!hold || hold.status !== 'reserved') throw new Error(UNAVAILABLE)
    const cardsFound = await db.query(
      `SELECT id, status, balance_cents, expires_at, initial_cents FROM gift_cards WHERE id = $1 FOR UPDATE`,
      [hold.gift_card_id],
    )
    const card = cardsFound.rows[0]
    const holdCents = asInt(hold.cents) ?? 0
    if (!card || !canConsume(spendSnapshot(card), holdCents, now)) throw new Error(UNAVAILABLE)
    const nextBalance = (asInt(card.balance_cents) ?? 0) - holdCents
    const nextStatus = nextBalance === 0 ? 'redeemed' : 'active'
    await db.query(`UPDATE gift_cards SET balance_cents = $2, status = $3, updated_at = $4 WHERE id = $1`, [
      card.id,
      nextBalance,
      nextStatus,
      now.toISOString(),
    ])
    const order = await db.query(
      `SELECT COALESCE(MAX(_order), -1) + 1 AS next_order FROM gift_cards_redemptions WHERE _parent_id = $1`,
      [card.id],
    )
    await db.query(
      `INSERT INTO gift_cards_redemptions (id, _order, _parent_id, used_at, reservation_id, cents, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        randomUUID(),
        asInt(order.rows[0]?.next_order) ?? 0,
        card.id,
        now.toISOString(),
        hold.reservation_id ?? null,
        holdCents,
        input.note?.trim() || '',
      ],
    )
    if (hold.reservation_id != null) {
      const reservations = await db.query(
        `SELECT id, total_cents, paid_cents, gift_cents FROM reservations WHERE id = $1 FOR UPDATE`,
        [hold.reservation_id],
      )
      const reservation = reservations.rows[0]
      if (!reservation) throw new Error(UNAVAILABLE)
      const total = asInt(reservation.total_cents) ?? 0
      const paid = asInt(reservation.paid_cents) ?? 0
      const gift = asInt(reservation.gift_cents) ?? 0
      const nextGift = gift + holdCents
      const remainder = remainderAfterGift(total, paid, nextGift)
      await db.query(`UPDATE reservations SET gift_cents = $2, balance_cents = $3, updated_at = $4 WHERE id = $1`, [
        reservation.id,
        nextGift,
        remainder,
        now.toISOString(),
      ])
    }
    await db.query(`UPDATE gift_card_holds SET status = 'consumed', updated_at = $2 WHERE id = $1 AND status = 'reserved'`, [
      hold.id,
      now.toISOString(),
    ])
    return { cardId: card.id, balanceCents: nextBalance, status: nextStatus, cents: holdCents }
  })
}

export async function releaseGiftCardHold(payload: Payload, holdId: string, now = new Date()) {
  return transaction(payload, async (db) => {
    const updated = await db.query(
      `UPDATE gift_card_holds SET status = 'released', updated_at = $2
       WHERE id = $1 AND status = 'reserved'
       RETURNING id, gift_card_id`,
      [holdId, now.toISOString()],
    )
    if (!updated.rowCount) return { released: false as const }
    return { released: true as const, cardId: updated.rows[0]?.gift_card_id ?? null }
  })
}

export async function recordGiftCardDelivery(
  payload: Payload,
  input: { cardId: number | string; recipient: string; status: 'pending' | 'sent' | 'failed'; resendId?: string | null; now?: Date },
) {
  if (input.status === 'sent' && !input.resendId) {
    throw new Error('Un envoi confirmé exige l’identifiant renvoyé par le service d’e-mail.')
  }
  const now = input.now ?? new Date()
  return transaction(payload, async (db) => {
    const order = await db.query(
      `SELECT COALESCE(MAX(_order), -1) + 1 AS next_order FROM gift_cards_deliveries WHERE _parent_id = $1`,
      [input.cardId],
    )
    const id = randomUUID()
    await db.query(
      `INSERT INTO gift_cards_deliveries (id, _order, _parent_id, sent_at, recipient, status, resend_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, asInt(order.rows[0]?.next_order) ?? 0, input.cardId, now.toISOString(), input.recipient, input.status, input.resendId || null],
    )
    return { id }
  })
}

export type GiftTheme = 'kids' | 'adults'
export type GiftKind = 'workshop' | 'amount'
export type GiftDelivery = 'buyer' | 'recipient'

export type GiftShopPublic = {
  enabled: boolean
  homeHighlight: boolean
  minimumCents: number
  amountsCents: number[]
  validityMonths: number | null
  validity: string
  howToUse: string
}

export type GiftCardPurchase = {
  theme: GiftTheme
  kind: GiftKind
  workshopSlug: string | null
  amountCents: number | null
  fromName: string
  recipientName: string
  message: string
  buyerEmail: string
  delivery: GiftDelivery
  recipientEmail: string
}

export type GiftCardCheckoutStart = {
  url: string
}

export const closedGiftShop: GiftShopPublic = {
  enabled: false,
  homeHighlight: false,
  minimumCents: DEFAULT_GIFT_MINIMUM_CENTS,
  amountsCents: DEFAULT_GIFT_SHORTCUTS_CENTS,
  validityMonths: null,
  validity: '',
  howToUse: '',
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isGiftTheme(value: unknown): value is GiftTheme {
  return value === 'kids' || value === 'adults'
}

export function isGiftKind(value: unknown): value is GiftKind {
  return value === 'workshop' || value === 'amount'
}

export function normalizePurchase(input: unknown): GiftCardPurchase | null {
  if (!input || typeof input !== 'object') return null
  const body = input as Record<string, unknown>
  const fromName = typeof body.fromName === 'string' ? body.fromName.trim() : ''
  const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim() : ''
  const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim() : ''
  const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const delivery = body.delivery === 'recipient' ? 'recipient' : body.delivery === 'buyer' ? 'buyer' : null
  const theme = isGiftTheme(body.theme) ? body.theme : null
  const kind = isGiftKind(body.kind) ? body.kind : null
  const workshopSlug = typeof body.workshopSlug === 'string' ? body.workshopSlug.trim() : ''
  const amountCents = typeof body.amountCents === 'number' ? body.amountCents : Number(body.amountCents)
  if (!theme || !kind || !delivery) return null
  if (fromName.length < 2 || fromName.length > 80) return null
  if (!emailPattern.test(buyerEmail) || buyerEmail.length > 200) return null
  if (message.length > 500) return null
  if (recipientName.length > 80) return null
  if (delivery === 'recipient' && !emailPattern.test(recipientEmail)) return null
  if (kind === 'workshop' && !workshopSlug) return null
  if (kind === 'amount' && (!Number.isInteger(amountCents) || amountCents < 1)) return null
  return {
    theme,
    kind,
    workshopSlug: kind === 'workshop' ? workshopSlug : null,
    amountCents: kind === 'amount' ? amountCents : null,
    fromName,
    recipientName,
    message,
    buyerEmail,
    delivery,
    recipientEmail: delivery === 'recipient' ? recipientEmail : '',
  }
}

function centsList(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const amounts = value.flatMap((row) => {
    const cents = row && typeof row === 'object' && 'cents' in row ? Number((row as { cents: unknown }).cents) : NaN
    return Number.isInteger(cents) && cents > 0 ? [cents] : []
  })
  return [...new Set(amounts)]
}

export async function readGiftShop(payload: Payload): Promise<GiftShopPublic> {
  try {
    const row = await readShop(payload)
    const shortcuts = centsList(row.amounts)
    return {
      enabled: row.enabled === true,
      homeHighlight: row.homeHighlight === true,
      minimumCents: giftMinimumCents(row.minimumCents),
      amountsCents: shortcuts.length ? shortcuts : DEFAULT_GIFT_SHORTCUTS_CENTS,
      validityMonths: giftValidityMonths(row.validityMonths),
      validity: typeof row.validity === 'string' ? row.validity.trim() : '',
      howToUse: typeof row.howToUse === 'string' ? row.howToUse.trim() : '',
    }
  } catch {
    return closedGiftShop
  }
}

/** Page publique : crée la carte `pending` et la session Stripe du serveur. */
export async function startGiftCardCheckout(
  payload: Payload,
  purchase: GiftCardPurchase,
  options: {
    origin: string
    createSession?: (
      params: Stripe.Checkout.SessionCreateParams,
      requestOptions: Stripe.RequestOptions,
    ) => Promise<CheckoutSession>
  },
): Promise<GiftCardCheckoutStart> {
  let workshopId: number | string | null = null
  let amountCents = purchase.amountCents
  if (purchase.kind === 'workshop') {
    const found = await payload.find({
      collection: 'workshops',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      where: { slug: { equals: purchase.workshopSlug || '' } },
    })
    const workshop = found.docs[0] as { id?: number | string; priceCents?: number | null } | undefined
    if (workshop?.id == null) throw new Error(WORKSHOP_UNAVAILABLE)
    workshopId = workshop.id
    amountCents = 1
  }
  if (purchase.kind === 'amount' && (amountCents == null || amountCents < 1)) throw new Error(AMOUNT_REFUSED)
  const created = await createGiftCardPurchase(
    payload,
    {
      theme: purchase.theme,
      kind: purchase.kind,
      workshopId,
      amountCents: amountCents ?? 0,
      buyerName: purchase.fromName,
      buyerEmail: purchase.buyerEmail,
      recipientName: purchase.recipientName,
      fromName: purchase.fromName,
      deliveryEmail: purchase.delivery === 'recipient' ? purchase.recipientEmail : purchase.buyerEmail,
      message: purchase.message,
    },
    { origin: options.origin, createSession: options.createSession },
  )
  return { url: created.checkoutUrl }
}

/** Abandon : la carte reste pending ou passe cancelled. Un paiement déjà reçu n’est pas annulé. */
export async function abandonGiftCardCheckout(
  payload: Payload,
  checkoutSessionId: string,
): Promise<'unknown' | 'abandoned' | 'paid'> {
  const id = checkoutSessionId.trim()
  if (!id) return 'unknown'
  try {
    const session = await getStripe().checkout.sessions.retrieve(id)
    if (session.payment_status === 'paid') {
      await fulfillGiftCardCheckout(payload, session)
      return 'paid'
    }
    const result = await cancelGiftCardCheckout(payload, session)
    if ('cancelled' in result && result.cancelled) return 'abandoned'
    if ('skipped' in result && result.status === 'active') return 'paid'
    return 'abandoned'
  } catch {
    return 'unknown'
  }
}
