/**
 * PDF officiel et envoi réel. Le code de la carte n’est pas régénéré.
 * Un envoi n’est marqué réussi qu’avec l’identifiant renvoyé par le service d’e-mail.
 */
import { getPayload, type Payload } from 'payload'

import { giftCardMailAlreadySent, recordGiftCardDelivery } from '@/lib/gift-cards'
import { sendGiftCardEmails, type GiftCardMailCard } from '@/lib/gift-card-mail'
import { buildGiftCardPdf, giftCardExpiryLabel, giftCardOfferLabel } from '@/lib/gift-card-pdf'

export class GiftCardDeliveryError extends Error {}

async function openPayload() {
  const { default: config } = await import('@payload-config')
  return getPayload({ config })
}

export type GiftCardPdfSource = {
  id: number | string
  code: string
  theme: 'kids' | 'adults'
  fromName?: string | null
  recipientName?: string | null
  expiresAt?: string | null
  initialCents?: number | null
}

type StoredCard = GiftCardPdfSource & {
  kind?: 'workshop' | 'amount' | null
  buyerName?: string | null
  buyerEmail?: string | null
  deliveryEmail?: string | null
  message?: string | null
  workshopTitle?: string | null
  workshopSlug?: string | null
}

async function loadCard(id: number | string): Promise<StoredCard | null> {
  const payload = await openPayload()
  const doc = await payload.findByID({
    collection: 'gift-cards' as 'reservations',
    id: id as number,
    depth: 1,
    overrideAccess: true,
  }).catch(() => null)
  if (!doc || typeof doc !== 'object') return null
  const row = doc as unknown as Record<string, unknown>
  const workshop = row.workshop
  const workshopTitle = workshop && typeof workshop === 'object' && 'title' in workshop
    ? String((workshop as { title?: unknown }).title || '')
    : workshop && typeof workshop === 'object' && 'name' in workshop
      ? String((workshop as { name?: unknown }).name || '')
      : null
  const workshopSlug = workshop && typeof workshop === 'object' && 'slug' in workshop
    ? String((workshop as { slug?: unknown }).slug || '')
    : null
  return {
    id: row.id as number | string,
    code: typeof row.code === 'string' ? row.code : '',
    theme: row.theme === 'adults' ? 'adults' : 'kids',
    fromName: typeof row.fromName === 'string' ? row.fromName : null,
    recipientName: typeof row.recipientName === 'string' ? row.recipientName : null,
    expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : null,
    initialCents: typeof row.initialCents === 'number' ? row.initialCents : null,
    kind: row.kind === 'workshop' ? 'workshop' : 'amount',
    buyerName: typeof row.buyerName === 'string' ? row.buyerName : null,
    deliveryEmail: typeof row.deliveryEmail === 'string' ? row.deliveryEmail : null,
    message: typeof row.message === 'string' ? row.message : null,
    workshopTitle,
    workshopSlug,
  }
}

function pdfInput(card: GiftCardPdfSource, stored: StoredCard | null) {
  const kind = stored?.kind === 'workshop' ? 'workshop' : 'amount'
  return {
    theme: card.theme,
    fromName: card.fromName || stored?.fromName || '',
    recipientName: card.recipientName || stored?.recipientName,
    offer: giftCardOfferLabel({
      kind,
      workshopTitle: stored?.workshopTitle,
      amountCents: card.initialCents ?? stored?.initialCents,
    }),
    expiresOn: giftCardExpiryLabel(card.expiresAt || stored?.expiresAt),
    code: card.code,
  }
}

export async function giftCardPdfBytes(card: GiftCardPdfSource): Promise<Uint8Array> {
  const stored = await loadCard(card.id).catch(() => null)
  return buildGiftCardPdf(pdfInput(card, stored))
}

/** Après paiement : PDF officiel et courriers déjà prévus. Un envoi déjà marqué n’est pas refait. */
export async function notifyPurchasedGiftCard(
  payload: Payload,
  cardId: number | string,
  send: typeof sendGiftCardEmails = sendGiftCardEmails,
) {
  const doc = await payload.findByID({
    collection: 'gift-cards',
    id: cardId,
    depth: 1,
    overrideAccess: true,
  }).catch(() => null)
  if (!doc || typeof doc !== 'object') return { missing: true as const }
  const row = doc as unknown as Record<string, unknown>
  if (giftCardMailAlreadySent(row.deliveries)) return { duplicate: true as const, cardId }
  const code = typeof row.code === 'string' ? row.code : ''
  const theme = row.theme === 'adults' ? 'adults' : 'kids'
  if (!code || (row.theme !== 'kids' && row.theme !== 'adults')) return { skipped: true as const, cardId }
  const workshop = row.workshop
  const workshopTitle = workshop && typeof workshop === 'object' && 'title' in workshop
    ? String((workshop as { title?: unknown }).title || '')
    : workshop && typeof workshop === 'object' && 'name' in workshop
      ? String((workshop as { name?: unknown }).name || '')
      : null
  const workshopSlug = workshop && typeof workshop === 'object' && 'slug' in workshop
    ? String((workshop as { slug?: unknown }).slug || '')
    : null
  const buyerEmail = typeof row.buyerEmail === 'string' ? row.buyerEmail : ''
  const deliveryEmail = typeof row.deliveryEmail === 'string' ? row.deliveryEmail : buyerEmail
  const rows = await send({
    code,
    theme,
    kind: row.kind === 'workshop' ? 'workshop' : 'amount',
    workshopTitle,
    workshopSlug,
    amountCents: typeof row.initialCents === 'number' ? row.initialCents : null,
    paidCents: typeof row.initialCents === 'number' ? row.initialCents : null,
    buyerName: typeof row.buyerName === 'string' ? row.buyerName : '',
    buyerEmail,
    fromName: typeof row.fromName === 'string' ? row.fromName : '',
    recipientName: typeof row.recipientName === 'string' ? row.recipientName : '',
    deliveryEmail,
    message: typeof row.message === 'string' ? row.message : '',
    expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : null,
    purchasedAt: typeof row.purchasedAt === 'string' ? row.purchasedAt : null,
    cardId,
    handTo: buyerEmail && deliveryEmail && buyerEmail.toLowerCase() !== deliveryEmail.toLowerCase() ? 'recipient' : 'buyer',
    paymentLabel: 'Paiement en ligne',
    reference: String(cardId),
  })
  for (const line of rows) {
    if (!line.recipient) continue
    await recordGiftCardDelivery(payload as never, {
      cardId,
      recipient: line.recipient,
      status: line.status === 'sent' ? 'sent' : 'failed',
      resendId: line.resendId || null,
    }).catch(() => null)
  }
  return { notified: true as const, cardId, count: rows.length }
}

export async function resendGiftCardPdf(card: GiftCardPdfSource): Promise<{ sent: boolean; reason: string }> {
  const payload = await openPayload()
  const stored = await loadCard(card.id).catch(() => null)
  const code = stored?.code || card.code
  if (code !== card.code) {
    return { sent: false, reason: 'Le code lu ne correspond pas. Aucun e-mail n’est parti.' }
  }
  const mailCard: GiftCardMailCard = {
    code,
    theme: card.theme,
    kind: stored?.kind === 'workshop' ? 'workshop' : 'amount',
    workshopTitle: stored?.workshopTitle,
    workshopSlug: stored?.workshopSlug,
    amountCents: card.initialCents ?? stored?.initialCents,
    paidCents: card.initialCents ?? stored?.initialCents,
    buyerName: stored?.buyerName || card.fromName || 'Marie',
    fromName: card.fromName || stored?.fromName || '',
    recipientName: card.recipientName || stored?.recipientName,
    deliveryEmail: stored?.deliveryEmail,
    message: stored?.message,
    expiresAt: card.expiresAt || stored?.expiresAt,
  }
  const rows = await sendGiftCardEmails(mailCard, { kinds: ['card'], force: true })
  const row = rows[0]
  if (!row) return { sent: false, reason: 'L’envoi n’a pas abouti. Le code est inchangé.' }
  if (row.status === 'sent' && row.resendId) {
    await recordGiftCardDelivery(payload, {
      cardId: card.id,
      recipient: row.recipient,
      status: 'sent',
      resendId: row.resendId,
    })
    return { sent: true, reason: 'PDF renvoyé. Le code est inchangé.' }
  }
  await recordGiftCardDelivery(payload, {
    cardId: card.id,
    recipient: row.recipient || stored?.deliveryEmail || 'inconnu',
    status: 'failed',
    resendId: row.resendId || null,
  }).catch(() => null)
  return { sent: false, reason: row.detail || 'L’envoi n’a pas abouti. Le code est inchangé.' }
}
