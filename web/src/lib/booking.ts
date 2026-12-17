import type { Payload } from 'payload'
import type Stripe from 'stripe'

import { assertCanOccupy, expireHolds, getRemainingSeats } from '@/lib/availability'
import { CHECKOUT_HOLD_MINUTES, getStripe, siteUrl } from '@/lib/stripe'
import { computeBookingQuote, type PaymentChoice } from './booking-pricing'
import { signBookingCancellation } from './booking-cancel'
import {
  holdPublicGift,
  quotePublicGiftCard,
  releasePublicGiftHolds,
  settleCoveredReservation,
  type PublicGiftQuote,
} from './gift-card-public'
import { ChildNamesError, childFirstNamesForBooking } from './child-names'
import { getPaymentSettings } from './payment-settings'

export { computeBookingQuote, type PaymentChoice } from './booking-pricing'

export type BookingQuote = {
  sessionId: number | string
  workshopTitle: string
  workshopSlug: string
  startsAt: string
  endsAt: string
  place: string | null
  participants: number
  unitPriceCents: number
  unitDepositCents: number
  totalCents: number
  depositCents: number
  chargeNowCents: number
  balanceAfterCents: number
  remainingSeats: number
}

export type BookingInput = {
  sessionId: number | string
  firstName: string
  lastName: string
  email: string
  phone?: string
  participants: number
  paymentChoice: PaymentChoice
  giftCode?: string
  /** Un prénom par place, seulement pour Pixel Kids. */
  childFirstNames?: string[]
}

export class BookingUnavailableError extends Error {}

function childNamesForQuote(title: string, seats: number, raw: string[] | undefined) {
  try {
    return childFirstNamesForBooking(title, seats, raw)
  } catch (error) {
    if (error instanceof ChildNamesError) throw new Error(error.message)
    throw error
  }
}

export async function loadBookableSession(payload: Payload, sessionId: number | string) {
  if (!/^[1-9]\d{0,9}$/.test(String(sessionId)) || Number(sessionId) > 2_147_483_647) {
    throw new BookingUnavailableError('Cette date est introuvable.')
  }
  const session = await payload.findByID({
    collection: 'sessions',
    id: sessionId,
    depth: 1,
    disableErrors: true,
    overrideAccess: false,
    context: { skipRemainingSeats: true },
  })
  if (!session || session._status !== 'published') {
    throw new BookingUnavailableError('Cette date n’est plus disponible à la réservation.')
  }
  if (session.state === 'cancelled' || Date.parse(session.startsAt) <= Date.now()) {
    throw new BookingUnavailableError('Cette date a déjà commencé, est complète ou a été annulée.')
  }

  const workshop = typeof session.workshop === 'object' && session.workshop ? session.workshop : null
  if (!workshop || workshop._status !== 'published') {
    throw new BookingUnavailableError('Cet atelier n’est plus disponible.')
  }
  const price = workshop.priceCents ?? 0
  const deposit = workshop.depositCents ?? -1
  if (!Number.isSafeInteger(price) || price < 1 || !Number.isSafeInteger(deposit) || deposit < 0 || deposit > price) {
    throw new BookingUnavailableError('Le tarif de cet atelier n’est pas encore confirmé.')
  }

  await expireHolds(payload, session.id)
  const fresh = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    depth: 0,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  }).catch(() => null)
  if (!fresh || fresh.state === 'cancelled' || fresh.state === 'full' || fresh.manualFull === true) {
    throw new BookingUnavailableError('Cette date a déjà commencé, est complète ou a été annulée.')
  }
  const remainingSeats = await getRemainingSeats(payload, session.id)
  if (remainingSeats == null || remainingSeats < 1) {
    throw new BookingUnavailableError('Cette date est complète.')
  }
  return {
    sessionId: session.id,
    workshopTitle: workshop.slug === 'recolle-toi-meuf' ? 'Recolle-toi Meuf' : workshop.title,
    workshopSlug: workshop.slug,
    startsAt: String(session.startsAt),
    endsAt: String(session.endsAt),
    place: session.place || null,
    unitPriceCents: price,
    unitDepositCents: deposit,
    remainingSeats,
  }
}

/**
 * Encaissement accepté : exactement l’acompte, ou exactement l’intégralité.
 * Avec une carte, seulement le complément (prix de la séance moins les centimes retenus).
 * Tout autre montant est refusé. Le paiement intégral sans carte reste accepté tel quel.
 */
export const settlementForStripeAmount = (
  reservation: {
    paymentMode?: string | null
    totalCents?: number | null
    depositCents?: number | null
    giftCardCents?: number | null
  },
  paidCents: number,
): { paidCents: number; balanceCents: number } | null => {
  if (reservation.paymentMode !== 'deposit' && reservation.paymentMode !== 'full') return null
  const total = reservation.totalCents
  const deposit = reservation.depositCents
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 1) return null
  if (typeof deposit !== 'number' || !Number.isInteger(deposit) || deposit < 0 || deposit > total) return null
  if (!Number.isInteger(paidCents) || paidCents < 1) return null
  const card = reservation.giftCardCents
  if (typeof card === 'number' && card > 0) {
    if (reservation.paymentMode !== 'full' || !Number.isInteger(card) || card >= total) return null
    if (paidCents === total - card) return { paidCents, balanceCents: 0 }
    return null
  }
  if (paidCents === total) return { paidCents, balanceCents: 0 }
  if (deposit >= 1 && paidCents === deposit) return { paidCents, balanceCents: total - deposit }
  return null
}

export async function buildBookingQuote(
  payload: Payload,
  sessionId: number | string,
  participants: number,
  paymentChoice: PaymentChoice,
): Promise<BookingQuote> {
  const session = await loadBookableSession(payload, sessionId)
  if (participants > session.remainingSeats) {
    throw new BookingUnavailableError(`Il ne reste que ${session.remainingSeats} place${session.remainingSeats > 1 ? 's' : ''}.`)
  }
  const money = computeBookingQuote({ ...session, participants, paymentChoice })
  return { ...session, participants, ...money }
}

type CreateStripeSession = (params: Stripe.Checkout.SessionCreateParams, options: Stripe.RequestOptions) =>
  Promise<Pick<Stripe.Checkout.Session, 'id' | 'url' | 'expires_at'>>

export async function createCheckoutBooking(
  payload: Payload,
  input: BookingInput,
  { origin = siteUrl(), createSession = (params, options) => getStripe().checkout.sessions.create(params, options) }:
    { origin?: string; createSession?: CreateStripeSession } = {},
) {
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const email = input.email.trim().toLowerCase()
  const phone = input.phone?.trim() || ''
  if (!firstName || !lastName || !email) throw new Error('Nom, prénom et e-mail sont obligatoires.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('L’adresse e-mail n’est pas valide.')

  const settings = await getPaymentSettings(payload)
  if (input.paymentChoice === 'deposit' && !settings.depositEnabled) {
    throw new Error('L’acompte n’est plus proposé. Le règlement se fait en intégralité.')
  }
  if (input.paymentChoice === 'full' && !settings.onlineFullEnabled) {
    throw new Error('Le paiement intégral en ligne n’est pas ouvert.')
  }

  const giftCode = input.giftCode?.trim() || ''
  let gift: PublicGiftQuote | null = null
  if (giftCode) {
    if (input.paymentChoice !== 'full') {
      throw new Error('Le code cadeau s’utilise avec le paiement de la séance, pas avec l’acompte.')
    }
    gift = await quotePublicGiftCard(payload, {
      code: giftCode,
      sessionId: input.sessionId,
      participants: input.participants,
      callerKey: `book:${email}`,
    })
  }

  const quote = await buildBookingQuote(payload, input.sessionId, input.participants, input.paymentChoice)
  const childFirstNames = childNamesForQuote(quote.workshopTitle, quote.participants, input.childFirstNames)
  await assertCanOccupy(payload, quote.sessionId, quote.participants)
  const openAttempt = await payload.find({
    collection: 'reservations',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: {
      and: [
        { session: { equals: quote.sessionId } },
        { email: { equals: email } },
        {
          or: [
            { paymentStatus: { equals: 'exception' } },
            { and: [{ status: { equals: 'held' } }, { heldUntil: { greater_than: new Date().toISOString() } }] },
          ],
        },
      ],
    },
  })
  if (openAttempt.docs.length > 0) {
    throw new BookingUnavailableError('Un paiement est déjà en cours ou à vérifier pour cette séance. Ne payez pas une seconde fois.')
  }

  const heldUntil = new Date(Date.now() + (CHECKOUT_HOLD_MINUTES + 1) * 60_000).toISOString()
  const reservation = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: Number(quote.sessionId),
      firstName,
      lastName,
      email,
      phone: phone || undefined,
      participants: quote.participants,
      ...(childFirstNames ? { childFirstNames } : {}),
      status: 'held',
      origin: 'online',
      paymentMode: input.paymentChoice,
      paymentStatus: 'pending',
      totalCents: quote.totalCents,
      depositCents: quote.depositCents,
      paidCents: 0,
      balanceCents: quote.totalCents,
      heldUntil,
      ...(gift ? { giftCard: gift.cardId, giftCardCents: gift.coveredCents } : {}),
    },
  })

  if (gift) {
    try {
      await holdPublicGift(payload, {
        code: giftCode,
        cents: gift.coveredCents,
        reservationId: reservation.id,
      })
    } catch (error) {
      await payload.update({
        collection: 'reservations',
        id: reservation.id,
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
    if (gift.dueCents === 0) {
      await settleCoveredReservation(payload, reservation.id)
      return {
        reservationId: reservation.id,
        checkoutUrl: null,
        checkoutSessionId: null,
        quote,
        gift,
        confirmed: true as const,
      }
    }
  }

  try {
    const expiresAt = Math.ceil(Date.now() / 1000) + (CHECKOUT_HOLD_MINUTES + 1) * 60
    const cancelToken = signBookingCancellation(reservation.id, payload.config.secret)
    const checkout = await createSession(
      {
        mode: 'payment',
        expires_at: expiresAt,
        success_url: `${origin}/reservation/retour/?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/reservation/annulation/?reservation=${reservation.id}&token=${cancelToken}`,
        customer_email: email,
        client_reference_id: String(reservation.id),
        payment_method_types: ['card'],
        line_items: [
          gift
            ? {
                quantity: 1,
                price_data: {
                  currency: 'eur',
                  unit_amount: gift.dueCents,
                  product_data: {
                    name: `Atelier ${quote.workshopTitle} — complément après carte cadeau`,
                    description: `${quote.participants} participant${quote.participants > 1 ? 's' : ''} · carte ${gift.coveredCents / 100} € · complément ${gift.dueCents / 100} €`,
                  },
                },
              }
            : {
                quantity: quote.participants,
                price_data: {
                  currency: 'eur',
                  unit_amount: input.paymentChoice === 'full' ? quote.unitPriceCents : quote.unitDepositCents,
                  product_data: {
                    name:
                      input.paymentChoice === 'full'
                        ? `Atelier ${quote.workshopTitle} — paiement intégral`
                        : `Atelier ${quote.workshopTitle} — acompte`,
                    description: `${quote.participants} participant${quote.participants > 1 ? 's' : ''} · solde sur place ${quote.balanceAfterCents / 100} €`,
                  },
                },
              },
        ],
        metadata: {
          reservationId: String(reservation.id),
          sessionId: String(quote.sessionId),
          paymentChoice: input.paymentChoice,
          participants: String(quote.participants),
        },
        payment_intent_data: {
          metadata: {
            reservationId: String(reservation.id),
            sessionId: String(quote.sessionId),
          },
        },
      },
      { idempotencyKey: `unica-checkout-${reservation.id}` },
    )

    if (!checkout.url) throw new Error('Stripe n’a pas renvoyé d’URL de paiement.')

    await payload.update({
      collection: 'reservations',
      id: reservation.id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        stripeCheckoutSessionId: checkout.id,
        heldUntil: new Date(checkout.expires_at * 1000).toISOString(),
      },
    })

    return {
      reservationId: reservation.id,
      checkoutUrl: checkout.url,
      checkoutSessionId: checkout.id,
      quote,
      gift,
      confirmed: false as const,
    }
  } catch (error) {
    if (gift) await releasePublicGiftHolds(payload, reservation.id).catch(() => undefined)
    await payload.update({
      collection: 'reservations',
      id: reservation.id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        status: 'cancelled',
        paymentStatus: 'failed',
        cancelledAt: new Date().toISOString(),
        adminNote: 'Annulée automatiquement : échec de création Stripe Checkout.',
      },
    })
    throw error
  }
}

export async function createOnSiteBooking(payload: Payload, input: Omit<BookingInput, 'paymentChoice'>) {
  const settings = await getPaymentSettings(payload)
  if (!settings.onSiteEnabled) throw new Error('La réservation avec paiement sur place n’est pas ouverte.')
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const email = input.email.trim().toLowerCase()
  const phone = input.phone?.trim() || ''
  if (!firstName || !lastName || !email) throw new Error('Nom, prénom et e-mail sont obligatoires.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('L’adresse e-mail n’est pas valide.')

  const quote = await buildBookingQuote(payload, input.sessionId, input.participants, 'full')
  const childFirstNames = childNamesForQuote(quote.workshopTitle, quote.participants, input.childFirstNames)
  await assertCanOccupy(payload, quote.sessionId, quote.participants)
  const reservation = await payload.create({
    collection: 'reservations',
    overrideAccess: true,
    data: {
      session: Number(quote.sessionId),
      firstName,
      lastName,
      email,
      phone: phone || undefined,
      participants: quote.participants,
      ...(childFirstNames ? { childFirstNames } : {}),
      status: 'confirmed',
      origin: 'online',
      paymentMode: 'none',
      payOnSite: true,
      paymentStatus: 'unpaid',
      totalCents: quote.totalCents,
      depositCents: 0,
      paidCents: 0,
      balanceCents: quote.totalCents,
      adminNote: 'Réservation confirmée. Paiement à encaisser sur place.',
    },
  })
  return { reservationId: reservation.id, quote }
}
