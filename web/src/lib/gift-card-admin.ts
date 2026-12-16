import type { Payload, TypedUser } from 'payload'

import { formatEuros } from './calendar'
import { GiftAmountError, remainderAfterGift } from './gift'
import { generateGiftCardCode, normalizeGiftCardCode } from './gift-card-code'
import { applicableGiftCents, cardMatchesWorkshop, normalizeGiftCode } from './gift-card-quote'
import { giftExpiresAt, readGiftShop } from './gift-cards'

export class GiftCardUseError extends Error {}

const REFUSAL = 'Ce code n’est pas utilisable.'

type LooseDoc = Record<string, unknown>
type LoosePayload = {
  find: (args: Record<string, unknown>) => Promise<{ docs: LooseDoc[] }>
  findByID: (args: Record<string, unknown>) => Promise<LooseDoc | null>
  create: (args: Record<string, unknown>) => Promise<LooseDoc>
  delete: (args: Record<string, unknown>) => Promise<unknown>
  db: {
    drizzle?: {
      execute: (query: unknown) => Promise<{ rows?: LooseDoc[] }>
      transaction?: (run: (tx: { execute: (query: unknown) => Promise<{ rows?: LooseDoc[] }> }) => Promise<void>) => Promise<void>
    }
  }
}

const loose = (payload: Payload) => payload as unknown as LoosePayload

const relationId = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id: unknown }).id
    if (typeof id === 'number' && Number.isInteger(id)) return id
  }
  return null
}

export function newGiftCode() {
  return generateGiftCardCode()
}

function eurosToCents(raw: string) {
  if (!raw) return 0
  const normalized = raw.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new GiftCardUseError('Indiquez un montant en euros, par exemple 15 ou 15,50.')
  }
  return Math.round(Number(normalized) * 100)
}

const recentChecks = new Map<string, number[]>()

function assertCheckRate(key: string) {
  const now = Date.now()
  const stamps = (recentChecks.get(key) ?? []).filter((stamp) => now - stamp < 60_000)
  if (stamps.length >= 20) throw new GiftCardUseError('Trop de vérifications. Patientez une minute avant de réessayer.')
  stamps.push(now)
  recentChecks.set(key, stamps)
}

export type GiftCardQuote = {
  cardId: number
  applicableCents: number
  balanceCents: number
  remainderCents: number
  manualGiftCents: number
}

async function loadSessionWorkshop(payload: Payload, user: TypedUser, sessionId: number) {
  const { docs } = await payload.find({
    collection: 'sessions',
    user,
    overrideAccess: false,
    depth: 1,
    limit: 1,
    context: { skipRemainingSeats: true },
    where: {
      id: { equals: sessionId },
      _status: { equals: 'published' },
      startsAt: { greater_than: new Date().toISOString() },
      state: { not_equals: 'cancelled' },
    },
  })
  const date = docs[0]
  const workshop = date?.workshop
  if (!workshop || typeof workshop !== 'object' || workshop._status !== 'published') {
    throw new GiftCardUseError('Cette date n’est plus proposée à la réservation.')
  }
  return { date, workshop }
}

export async function quoteGiftCardForSession(
  payload: Payload,
  user: TypedUser,
  input: {
    sessionId: number
    code: string
    totalCents: number
    paidCents: number
    manualGiftCents: number
    rateKey: string
  },
): Promise<GiftCardQuote> {
  assertCheckRate(input.rateKey)
  const compact = normalizeGiftCode(input.code)
  const canonical = normalizeGiftCardCode(input.code)
  const codes = [...new Set([canonical, compact].filter((value): value is string => Boolean(value)))]
  if (!codes.length || compact.length < 8) throw new GiftCardUseError(REFUSAL)
  let remainderBefore: number
  try {
    remainderBefore = remainderAfterGift(input.totalCents, input.paidCents, input.manualGiftCents)
  } catch (error) {
    throw new GiftCardUseError(error instanceof GiftAmountError ? error.message : 'Les montants ne peuvent pas être négatifs.')
  }
  if (remainderBefore === 0) {
    throw new GiftCardUseError('Il ne reste rien à déduire sur cette réservation.')
  }
  const { workshop } = await loadSessionWorkshop(payload, user, input.sessionId)
  const found = await loose(payload).find({
    collection: 'gift-cards',
    user,
    overrideAccess: false,
    depth: 0,
    limit: 1,
    where: { or: codes.map((value) => ({ code: { equals: value } })) },
  })
  const card = found.docs[0]
  const balance = typeof card?.balanceCents === 'number' ? card.balanceCents : 0
  const status = typeof card?.status === 'string' ? card.status : ''
  const expiresAt = typeof card?.expiresAt === 'string' ? Date.parse(card.expiresAt) : null
  const expired = expiresAt != null && Number.isFinite(expiresAt) && expiresAt <= Date.now()
  const usable = Boolean(card) && status === 'active' && balance > 0 && !expired
  if (!usable || typeof card?.id !== 'number') throw new GiftCardUseError(REFUSAL)
  const kind = typeof card.kind === 'string' ? card.kind : ''
  const cardWorkshop = relationId(card.workshop)
  if (!cardMatchesWorkshop(kind, cardWorkshop, workshop.id)) {
    throw new GiftCardUseError('Cette carte est prévue pour un autre atelier.')
  }
  const applicableCents = applicableGiftCents(balance, remainderBefore)
  if (applicableCents <= 0) throw new GiftCardUseError(REFUSAL)
  const remainderCents = remainderBefore - applicableCents
  return {
    cardId: card.id,
    applicableCents,
    balanceCents: balance,
    remainderCents,
    manualGiftCents: input.manualGiftCents,
  }
}

export function describeGiftQuote(quote: GiftCardQuote) {
  const deducted = `Carte cadeau : ${formatEuros(quote.applicableCents)} déduits.`
  const left = quote.remainderCents === 0
    ? ' Rien à encaisser en plus.'
    : ` Reste à payer : ${formatEuros(quote.remainderCents)}.`
  return deducted + left
}

/**
 * Débit au moment de la confirmation, via la retenue puis la confirmation du serveur.
 * Le code n’est pas régénéré. Un échec ne laisse pas de retenue ouverte.
 */
export async function redeemGiftCardAtConfirmation(
  payload: Payload,
  args: { cardId: number; cents: number; reservationId: number },
) {
  const { confirmGiftCardRedemption, releaseGiftCardHold, reserveGiftCardAmount } = await import('@/lib/gift-cards')
  const found = await loose(payload).findByID({
    collection: 'gift-cards',
    id: args.cardId,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)
  const code = found && typeof found.code === 'string' ? found.code : ''
  if (!code) {
    throw new GiftCardUseError('Ce code n’est pas utilisable. Aucun montant n’a été déduit.')
  }
  let holdId = ''
  try {
    const hold = await reserveGiftCardAmount(payload, {
      code,
      cents: args.cents,
      reservationId: args.reservationId,
    })
    holdId = hold.holdId
    await confirmGiftCardRedemption(payload, { holdId, note: 'Réservation en magasin' })
  } catch (error) {
    if (holdId) await releaseGiftCardHold(payload, holdId).catch(() => null)
    if (error instanceof GiftCardUseError) throw error
    throw new GiftCardUseError(
      'Le débit de la carte n’a pas abouti. La réservation n’est pas conservée et le crédit n’est pas utilisé.',
    )
  }
}

export async function createManualGiftCard(payload: Payload, user: TypedUser, form: FormData) {
  const entry = form.get('entry') === 'already-sold' ? 'already-sold' : 'counter'
  const theme = form.get('theme') === 'adults' ? 'adults' : form.get('theme') === 'kids' ? 'kids' : ''
  const kind = form.get('kind') === 'workshop' ? 'workshop' : form.get('kind') === 'amount' ? 'amount' : ''
  if (!theme) throw new GiftCardUseError('Choisissez l’univers de la carte.')
  if (!kind) throw new GiftCardUseError('Choisissez le type de carte.')
  const initialCents = eurosToCents(String(form.get('amount') ?? '').trim())
  if (initialCents <= 0) throw new GiftCardUseError('Indiquez le montant de la carte, en euros.')
  const workshopRaw = String(form.get('workshop') ?? '').trim()
  const workshop = kind === 'workshop' ? Number(workshopRaw) : null
  if (kind === 'workshop' && !Number.isInteger(workshop)) throw new GiftCardUseError('Choisissez l’atelier de la carte.')
  const buyerName = String(form.get('buyerName') ?? '').trim()
  const fromName = String(form.get('fromName') ?? '').trim()
  const recipientName = String(form.get('recipientName') ?? '').trim()
  const deliveryEmail = String(form.get('deliveryEmail') ?? '').trim().toLowerCase()
  if (!buyerName || !fromName) throw new GiftCardUseError('Indiquez l’acheteur et le nom après « Offert par ».')
  if (deliveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deliveryEmail)) {
    throw new GiftCardUseError('Vérifiez l’adresse e-mail.')
  }
  const printed = normalizeGiftCardCode(String(form.get('code') ?? ''))
  const compact = normalizeGiftCode(String(form.get('code') ?? ''))
  const code = entry === 'already-sold' ? printed || compact : newGiftCode()
  if (entry === 'already-sold' && code.length < 8) throw new GiftCardUseError('Saisissez le code déjà imprimé sur la carte.')
  const purchasedAt = String(form.get('purchasedAt') ?? '').trim()
  const typedExpiry = String(form.get('expiresAt') ?? '').trim()
  const activatedAt = purchasedAt ? new Date(purchasedAt) : new Date()
  const shop = await readGiftShop(payload)
  const expiresAt = typedExpiry
    ? new Date(typedExpiry).toISOString()
    : giftExpiresAt(activatedAt, shop.validityMonths)
  const created = await loose(payload).create({
    collection: 'gift-cards',
    user,
    overrideAccess: false,
    depth: 0,
    data: {
      code,
      theme,
      kind,
      workshop: workshop ?? undefined,
      initialCents,
      balanceCents: initialCents,
      buyerName,
      fromName,
      recipientName: recipientName || undefined,
      deliveryEmail: deliveryEmail || undefined,
      message: String(form.get('message') ?? '').trim() || undefined,
      purchasedAt: activatedAt.toISOString(),
      expiresAt: expiresAt ?? undefined,
      status: 'active',
      origin: 'manual',
      redemptions: [],
      deliveries: [],
    },
  })
  const saved = typeof created.code === 'string' ? created.code : code
  return entry === 'already-sold'
    ? `La carte déjà vendue est enregistrée. Code : ${saved}. Aucun e-mail n’est parti.`
    : `La carte vendue à l’atelier est créée. Code : ${saved}. Aucun e-mail n’est parti.`
}
