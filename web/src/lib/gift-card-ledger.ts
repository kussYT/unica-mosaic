/** Décisions de débit, partagées par le SQL et les tests sans base. */

export const VERIFY_LIMIT = 8
export const VERIFY_WINDOW_MS = 10 * 60 * 1000

export type SpendCard = {
  status: string
  balanceCents: number
  expiresAt: string | null
}

export type HoldStatus = 'reserved' | 'consumed' | 'released'

export type LedgerHold = {
  id: string
  cardId: string
  cents: number
  reservationId: string | null
  status: HoldStatus
}

export type LedgerCard = SpendCard & {
  id: string
  code: string
  initialCents: number
  redemptions: Array<{ at: string; reservationId: string | null; cents: number; note: string }>
}

export function cardIsExpired(expiresAt: string | null, now: Date) {
  if (!expiresAt) return false
  const time = new Date(expiresAt).getTime()
  return Number.isFinite(time) && time <= now.getTime()
}

export function canReserve(card: SpendCard, openHoldCents: number, amountCents: number, now: Date) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 1) return false
  if (!Number.isSafeInteger(card.balanceCents) || card.balanceCents < 0) return false
  if (!Number.isSafeInteger(openHoldCents) || openHoldCents < 0) return false
  if (card.status !== 'active') return false
  if (cardIsExpired(card.expiresAt, now)) return false
  return card.balanceCents - openHoldCents >= amountCents
}

export function canConsume(card: SpendCard, holdCents: number, now: Date) {
  if (!Number.isSafeInteger(holdCents) || holdCents < 1) return false
  if (card.status !== 'active') return false
  if (cardIsExpired(card.expiresAt, now)) return false
  return card.balanceCents >= holdCents
}

type Bucket = { start: number; count: number }

export function consumeVerifyAttempt(
  buckets: Map<string, Bucket>,
  key: string,
  now = Date.now(),
  limit = VERIFY_LIMIT,
  windowMs = VERIFY_WINDOW_MS,
) {
  const current = buckets.get(key)
  if (!current || now - current.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 })
    return true
  }
  current.count += 1
  return current.count <= limit
}

const locks = new Map<string, Promise<void>>()

async function withLock<T>(key: string, run: () => Promise<T> | T): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve()
  let release: () => void = () => {}
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  locks.set(
    key,
    previous.then(() => current),
  )
  await previous
  try {
    return await run()
  } finally {
    release()
  }
}

/** Journal en mémoire : même règles que la transaction SQL, pour les tests isolés. */
export class MemoryGiftCardLedger {
  readonly cards = new Map<string, LedgerCard>()
  readonly holds = new Map<string, LedgerHold>()

  add(card: LedgerCard) {
    this.cards.set(card.id, card)
  }

  openHoldCents(cardId: string) {
    let total = 0
    for (const hold of this.holds.values()) {
      if (hold.cardId === cardId && hold.status === 'reserved') total += hold.cents
    }
    return total
  }

  reserve(cardId: string, cents: number, reservationId: string | null, now = new Date()) {
    return withLock(cardId, () => {
      const card = this.cards.get(cardId)
      if (!card || !canReserve(card, this.openHoldCents(cardId), cents, now)) return null
      const hold: LedgerHold = {
        id: `hold-${this.holds.size + 1}-${cardId}`,
        cardId,
        cents,
        reservationId,
        status: 'reserved',
      }
      this.holds.set(hold.id, hold)
      return hold
    })
  }

  confirm(holdId: string, now = new Date()) {
    const existing = this.holds.get(holdId)
    if (!existing) return null
    return withLock(existing.cardId, () => {
      const hold = this.holds.get(holdId)
      const card = hold ? this.cards.get(hold.cardId) : undefined
      if (!hold || hold.status !== 'reserved' || !card || !canConsume(card, hold.cents, now)) return null
      card.balanceCents -= hold.cents
      if (card.balanceCents === 0) card.status = 'redeemed'
      card.redemptions.push({
        at: now.toISOString(),
        reservationId: hold.reservationId,
        cents: hold.cents,
        note: '',
      })
      hold.status = 'consumed'
      return { hold, balanceCents: card.balanceCents, status: card.status }
    })
  }

  release(holdId: string) {
    const existing = this.holds.get(holdId)
    if (!existing) return false
    return withLock(existing.cardId, () => {
      const hold = this.holds.get(holdId)
      if (!hold || hold.status !== 'reserved') return false
      hold.status = 'released'
      return true
    })
  }
}
