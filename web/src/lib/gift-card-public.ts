import type { Payload } from 'payload'

import { cardIsExpired, consumeVerifyAttempt } from '@/lib/gift-card-ledger'
import { normalizeGiftCardCode } from '@/lib/gift-card-code'
import { applicableGiftCents, cardMatchesWorkshop, normalizeGiftCode } from '@/lib/gift-card-quote'

/**
 * Usage public d’une carte déjà vendue.
 * La carte vaut les centimes stockés à l’achat (initialCents, puis le solde),
 * jamais le tarif actuel de l’atelier s’il a changé.
 * L’achat d’une carte ne retient pas de place : seule cette réservation le fait.
 */

export class PublicGiftError extends Error {}

export const GIFT_REFUSAL = {
  missing: 'Ce code cadeau n’existe pas.',
  expired: 'Ce code cadeau est expiré.',
  unpaid: 'Cette carte n’est pas payée.',
  empty: 'Cette carte est déjà vide.',
  insufficient: 'Le solde de cette carte est insuffisant.',
  workshop: 'Cette carte est prévue pour un autre atelier.',
  full: 'Cette séance est complète.',
  limited: 'Trop de vérifications. Patientez avant de réessayer.',
} as const

const checks = new Map<string, { start: number; count: number }>()

export type PublicGiftQuote = {
  cardId: number
  /** Montant payé à l’achat, en centimes stockés. */
  initialCents: number
  totalCents: number
  coveredCents: number
  dueCents: number
  /** Solde de la carte encore disponible après cet usage. */
  balanceAfterCents: number
}

type CardRow = {
  id: number
  status?: string | null
  kind?: string | null
  balanceCents?: number | null
  initialCents?: number | null
  expiresAt?: string | null
  workshop?: unknown
}

const relationId = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id: unknown }).id
    if (typeof id === 'number' && Number.isInteger(id)) return id
  }
  return null
}

type Pool = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>
}

const poolOf = (payload: Payload) => {
  const pool = (payload.db as { pool?: Pool }).pool
  return pool?.query ? pool : null
}

async function openHoldCents(payload: Payload, cardId: number) {
  const pool = poolOf(payload)
  if (!pool) return 0
  const result = await pool.query(
    `SELECT COALESCE(SUM(cents), 0) AS held FROM gift_card_holds WHERE gift_card_id = $1 AND status = 'reserved'`,
    [cardId],
  )
  const held = Number(result.rows[0]?.held)
  return Number.isSafeInteger(held) ? held : 0
}

async function reservedHolds(payload: Payload, reservationId: number | string) {
  const pool = poolOf(payload)
  if (!pool) return []
  const result = await pool.query(
    `SELECT id FROM gift_card_holds WHERE reservation_id = $1 AND status = 'reserved'`,
    [reservationId],
  )
  return result.rows.map((row) => String(row.id))
}

function codeVariants(raw: string) {
  const compact = normalizeGiftCode(raw)
  const canonical = normalizeGiftCardCode(raw)
  return [...new Set([canonical, compact].filter((value): value is string => Boolean(value)))]
}

async function findCard(payload: Payload, raw: string): Promise<CardRow | null> {
  const codes = codeVariants(raw)
  if (!codes.length || normalizeGiftCode(raw).length < 8) return null
  const found = await payload.find({
    collection: 'gift-cards',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { or: codes.map((value) => ({ code: { equals: value } })) },
  })
  const card = found.docs[0]
  if (!card || typeof card.id !== 'number') return null
  return card as CardRow
}

function refuseCard(card: CardRow, available: number, now: Date): string | null {
  const status = card.status || ''
  const balance = typeof card.balanceCents === 'number' ? card.balanceCents : 0
  if (status === 'pending' || status === 'draft') return GIFT_REFUSAL.unpaid
  if (status === 'expired' || cardIsExpired(card.expiresAt ?? null, now)) return GIFT_REFUSAL.expired
  if (status === 'redeemed' || balance < 1) return GIFT_REFUSAL.empty
  if (status !== 'active') return GIFT_REFUSAL.unpaid
  if (available < 1) return GIFT_REFUSAL.insufficient
  return null
}

export async function quotePublicGiftCard(
  payload: Payload,
  input: { code: string; sessionId: number | string; participants: number; callerKey?: string; now?: Date },
): Promise<PublicGiftQuote> {
  const now = input.now ?? new Date()
  const key = input.callerKey || 'public'
  if (!consumeVerifyAttempt(checks, key, now.getTime())) throw new PublicGiftError(GIFT_REFUSAL.limited)

  const participants = input.participants
  if (!Number.isSafeInteger(participants) || participants < 1) {
    throw new PublicGiftError('Choisissez un nombre de places.')
  }

  const { loadBookableSession, BookingUnavailableError } = await import('@/lib/booking')
  let session: Awaited<ReturnType<typeof loadBookableSession>>
  try {
    session = await loadBookableSession(payload, input.sessionId)
  } catch (error) {
    if (error instanceof BookingUnavailableError && /complète/.test(error.message)) {
      throw new PublicGiftError(GIFT_REFUSAL.full)
    }
    throw error
  }
  if (participants > session.remainingSeats) throw new PublicGiftError(GIFT_REFUSAL.full)

  const dated = await payload.findByID({
    collection: 'sessions',
    id: session.sessionId,
    depth: 1,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  const workshop = dated && typeof dated.workshop === 'object' ? dated.workshop : null
  const workshopId = workshop && typeof workshop.id === 'number' ? workshop.id : null
  if (!workshopId) throw new PublicGiftError('Cet atelier n’est plus disponible.')

  const totalCents = session.unitPriceCents * participants
  if (!Number.isSafeInteger(totalCents) || totalCents < 1) {
    throw new PublicGiftError('Le tarif de cet atelier n’est pas encore confirmé.')
  }

  const card = await findCard(payload, input.code)
  if (!card) throw new PublicGiftError(GIFT_REFUSAL.missing)
  const open = await openHoldCents(payload, card.id)
  const balance = typeof card.balanceCents === 'number' ? card.balanceCents : 0
  const available = balance - open
  const refusal = refuseCard(card, available, now)
  if (refusal) throw new PublicGiftError(refusal)

  const kind = typeof card.kind === 'string' ? card.kind : ''
  if (!cardMatchesWorkshop(kind, relationId(card.workshop), workshopId)) {
    throw new PublicGiftError(GIFT_REFUSAL.workshop)
  }

  // Couverture plafonnée par le prix de la séance, pas par un nouveau tarif de carte.
  const coveredCents = applicableGiftCents(available, totalCents)
  if (coveredCents < 1) throw new PublicGiftError(GIFT_REFUSAL.insufficient)
  const initialCents = typeof card.initialCents === 'number' ? card.initialCents : balance
  return {
    cardId: card.id,
    initialCents,
    totalCents,
    coveredCents,
    dueCents: totalCents - coveredCents,
    balanceAfterCents: available - coveredCents,
  }
}

export async function holdPublicGift(
  payload: Payload,
  input: { code: string; cents: number; reservationId: number | string },
) {
  const { reserveGiftCardAmount } = await import('@/lib/gift-cards')
  try {
    return await reserveGiftCardAmount(payload, {
      code: input.code,
      cents: input.cents,
      reservationId: input.reservationId,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (/indisponible|montant/i.test(message)) throw new PublicGiftError(GIFT_REFUSAL.insufficient)
    throw error
  }
}

export async function releasePublicGiftHolds(payload: Payload, reservationId: number | string) {
  const ids = await reservedHolds(payload, reservationId)
  if (!ids.length) return { released: 0 }
  const { releaseGiftCardHold } = await import('@/lib/gift-cards')
  let released = 0
  for (const holdId of ids) {
    const result = await releaseGiftCardHold(payload, holdId)
    if (result.released) released += 1
  }
  return { released }
}

/** Débit définitif d’une retenue déjà posée. Sans retenue ouverte, rien n’est consommé. */
export async function confirmPublicGiftHold(payload: Payload, reservationId: number | string) {
  const ids = await reservedHolds(payload, reservationId)
  if (ids.length !== 1) throw new PublicGiftError(GIFT_REFUSAL.insufficient)
  const { confirmGiftCardRedemption } = await import('@/lib/gift-cards')
  return confirmGiftCardRedemption(payload, { holdId: ids[0], note: 'Réservation en ligne' })
}

/** Couverture totale : confirmer la place, puis débiter une fois, puis les e-mails déjà en place. */
export async function settleCoveredReservation(payload: Payload, reservationId: number | string) {
  try {
    await payload.update({
      collection: 'reservations',
      id: reservationId,
      overrideAccess: true,
      data: {
        status: 'confirmed',
        paymentStatus: 'pending',
        paidCents: 0,
      },
    })
  } catch (error) {
    await releasePublicGiftHolds(payload, reservationId)
    await payload.update({
      collection: 'reservations',
      id: reservationId,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancelledAt: new Date().toISOString(),
      },
    }).catch(() => undefined)
    throw error
  }

  try {
    await confirmPublicGiftHold(payload, reservationId)
  } catch (error) {
    await releasePublicGiftHolds(payload, reservationId)
    await payload.update({
      collection: 'reservations',
      id: reservationId,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancelledAt: new Date().toISOString(),
      },
    }).catch(() => undefined)
    throw error
  }

  await payload.update({
    collection: 'reservations',
    id: reservationId,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: { paymentStatus: 'paid' },
  })

  const { resendReservationEmails } = await import('@/lib/stripe-fulfillment')
  await resendReservationEmails(payload, reservationId).catch(() => undefined)
}
