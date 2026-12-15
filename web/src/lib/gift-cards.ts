import type { Payload } from 'payload'

/**
 * Interface publique des cartes cadeaux.
 * TODO(intégration feat/gift-cards-backend) : startGiftCardCheckout doit créer une carte
 * `pending` puis une session Stripe, et ne passer `active` que dans le webhook
 * `checkout.session.completed`, de façon idempotente. abandonGiftCardCheckout doit
 * laisser la carte `pending` ou `cancelled`, sans débit. Ne pas dupliquer Stripe ici.
 *
 * URLs attendues une fois le paiement branché :
 * succès `${origin}/cartes-cadeaux/retour/?session_id={CHECKOUT_SESSION_ID}`
 * abandon `${origin}/cartes-cadeaux/annulation/?session_id={CHECKOUT_SESSION_ID}`
 */

export type GiftTheme = 'kids' | 'adults'
export type GiftKind = 'workshop' | 'amount'
export type GiftDelivery = 'buyer' | 'recipient'

export type GiftShopPublic = {
  enabled: boolean
  homeHighlight: boolean
  amountsCents: number[]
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
  amountsCents: [],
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
    const doc = await payload.findGlobal({ slug: 'gift-shop' as 'page-cours', depth: 0 })
    const row = doc as unknown as Record<string, unknown>
    return {
      enabled: row.enabled === true,
      homeHighlight: row.homeHighlight === true,
      amountsCents: centsList(row.amounts),
      validity: typeof row.validity === 'string' ? row.validity.trim() : '',
      howToUse: typeof row.howToUse === 'string' ? row.howToUse.trim() : '',
    }
  } catch {
    return closedGiftShop
  }
}

export async function startGiftCardCheckout(
  _payload: Payload,
  _purchase: GiftCardPurchase,
  _options: { origin: string },
): Promise<GiftCardCheckoutStart> {
  // TODO(intégration feat/gift-cards-backend)
  throw new Error('Le paiement en ligne des cartes n’est pas encore ouvert.')
}

export async function abandonGiftCardCheckout(
  _payload: Payload,
  _checkoutSessionId: string,
): Promise<'unknown' | 'abandoned' | 'paid'> {
  // TODO(intégration feat/gift-cards-backend) : pending ou cancelled, jamais de débit.
  return 'unknown'
}
