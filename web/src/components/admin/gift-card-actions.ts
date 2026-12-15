'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { createManualGiftCard, GiftCardUseError, quoteGiftCardForSession, describeGiftQuote } from '@/lib/gift-card-admin'
import { GiftAmountError, remainderAfterGift } from '@/lib/gift'
import { eurosToCents, StoreInputError } from '@/lib/store'

export type GiftCardActionResult = { success?: string; error?: string }

async function staffPayload() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { payload, user: null }
  return { payload, user }
}

export async function createGiftCardAction(_state: GiftCardActionResult, form: FormData): Promise<GiftCardActionResult> {
  const { payload, user } = await staffPayload()
  if (!user) return { error: 'Connectez-vous au back-office pour continuer.' }
  try {
    const success = await createManualGiftCard(payload, user, form)
    revalidatePath('/admin/collections/gift-cards')
    return { success }
  } catch (error) {
    if (error instanceof GiftCardUseError) return { error: error.message }
    payload.logger.error({ err: error }, 'Création de carte cadeau')
    return { error: 'La carte n’a pas été enregistrée. Aucun e-mail n’est parti.' }
  }
}

export async function previewGiftCardAction(_state: GiftCardActionResult, form: FormData): Promise<GiftCardActionResult> {
  const { payload, user } = await staffPayload()
  if (!user) return { error: 'Connectez-vous au back-office pour continuer.' }
  try {
    const sessionId = Number(String(form.get('session') ?? ''))
    if (!Number.isInteger(sessionId)) return { error: 'Choisissez une date d’atelier.' }
    const participants = Number(String(form.get('participants') ?? '1'))
    const paidCents = eurosToCents(String(form.get('paid') ?? '').trim())
    const manualGiftCents = eurosToCents(String(form.get('gift') ?? '').trim())
    const typedTotal = String(form.get('total') ?? '').trim()
    const { docs } = await payload.find({
      collection: 'sessions',
      user,
      overrideAccess: false,
      depth: 1,
      limit: 1,
      context: { skipRemainingSeats: true },
      where: { id: { equals: sessionId } },
    })
    const workshop = docs[0]?.workshop
    const price = workshop && typeof workshop === 'object' && typeof workshop.priceCents === 'number' ? workshop.priceCents : null
    const totalCents = typedTotal ? eurosToCents(typedTotal) : price != null ? price * participants : paidCents
    try {
      remainderAfterGift(totalCents, paidCents, manualGiftCents)
    } catch (error) {
      return { error: error instanceof GiftAmountError ? error.message : 'Les montants ne peuvent pas être négatifs.' }
    }
    const quote = await quoteGiftCardForSession(payload, user, {
      sessionId,
      code: String(form.get('giftCardCode') ?? ''),
      totalCents,
      paidCents,
      manualGiftCents,
      rateKey: String(user.id),
    })
    return { success: describeGiftQuote(quote) }
  } catch (error) {
    if (error instanceof GiftCardUseError || error instanceof StoreInputError) return { error: error.message }
    return { error: 'Ce code n’est pas utilisable.' }
  }
}
