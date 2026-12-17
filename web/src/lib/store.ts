import type { Payload, TypedUser } from 'payload'

import { formatEuros, parisDay, parisTime } from './calendar'
import { ChildNamesError, childFirstNamesForBooking } from './child-names'
import { notifyManualConfirmation } from './manual-confirmation'
import { collectedPaymentStatus, GiftAmountError, remainderAfterGift } from './gift'
import {
  describeGiftQuote,
  GiftCardUseError,
  quoteGiftCardForSession,
  redeemGiftCardAtConfirmation,
} from './gift-card-admin'

export class StoreInputError extends Error {}

function field(form: FormData, key: string, max = 200) {
  const input = form.get(key)
  const value = typeof input === 'string' ? input.trim() : ''
  if (value.length > max) throw new StoreInputError('Un champ contient trop de caractères.')
  return value
}

function positiveInteger(value: string, message: string) {
  const number = Number(value)
  if (!/^\d+$/.test(value) || !Number.isInteger(number) || number < 1 || number > 2_147_483_647) {
    throw new StoreInputError(message)
  }
  return number
}

export function eurosToCents(raw: string) {
  if (!raw) return 0
  const normalized = raw.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new StoreInputError('Indiquez un montant en euros, par exemple 15 ou 15,50.')
  return Math.round(Number(normalized) * 100)
}

export function parisWorkshopTime(day: string, time: string) {
  const message = 'Indiquez une date et une heure valides (heure de Paris).'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) throw new StoreInputError(message)
  const utc = Date.parse(`${day}T${time}:00Z`)
  if (!Number.isFinite(utc)) throw new StoreInputError(message)
  const matches = [1, 2].map((hours) => new Date(utc - hours * 3_600_000)).filter(
    (date) => parisDay(date).key === day && parisTime(date.toISOString()) === time,
  )
  if (matches.length !== 1) throw new StoreInputError('Cette heure est invalide ou ambiguë. Vérifiez le changement d’heure.')
  return matches[0].toISOString()
}

export async function createStoreSession(payload: Payload, user: TypedUser, form: FormData) {
  const workshop = positiveInteger(field(form, 'workshop'), 'Choisissez un atelier.')
  const day = field(form, 'day')
  const startsAt = parisWorkshopTime(day, field(form, 'start'))
  const endsAt = parisWorkshopTime(day, field(form, 'end'))
  const capacity = positiveInteger(field(form, 'capacity'), 'Indiquez le nombre de places.')
  if (Date.parse(startsAt) <= Date.now()) throw new StoreInputError('Choisissez une date et une heure à venir.')
  if (endsAt <= startsAt) throw new StoreInputError('L’heure de fin doit suivre l’heure de début.')
  const { docs: [publishedWorkshop] } = await payload.find({
    collection: 'workshops', user, overrideAccess: false, depth: 0, limit: 1,
    where: { id: { equals: workshop }, _status: { equals: 'published' } },
  })
  if (!publishedWorkshop) throw new StoreInputError('Choisissez un atelier publié.')
  await payload.create({
    collection: 'sessions', user, overrideAccess: false, depth: 0, context: { skipRemainingSeats: true },
    data: { workshop, startsAt, endsAt, capacity, place: field(form, 'place') || undefined, state: 'scheduled', visibleOnSite: form.get('listed') === 'on', _status: 'published' },
  })
  return 'La date a été publiée dans le calendrier.'
}

export async function createAppearance(payload: Payload, user: TypedUser, form: FormData) {
  const title = field(form, 'title', 120)
  if (!title) throw new StoreInputError('Indiquez le nom de l’événement.')
  const day = field(form, 'day')
  const startsAt = parisWorkshopTime(day, field(form, 'start'))
  const endRaw = field(form, 'end')
  const endsAt = endRaw ? parisWorkshopTime(day, endRaw) : undefined
  if (endsAt && endsAt <= startsAt) throw new StoreInputError('L’heure de fin doit suivre l’heure de début.')
  const place = field(form, 'place')
  const note = field(form, 'note', 500)
  await payload.create({
    collection: 'appearances', user, overrideAccess: false, depth: 0,
    data: { title, startsAt, endsAt, place: place || undefined, note: note || undefined },
  })
  return 'L’événement est ajouté au calendrier.'
}

export async function createStoreReservation(payload: Payload, user: TypedUser, form: FormData) {
  const session = positiveInteger(field(form, 'session'), 'Choisissez une date d’atelier.')
  const participants = positiveInteger(field(form, 'participants'), 'Indiquez le nombre de participants.')
  const firstName = field(form, 'firstName')
  const lastName = field(form, 'lastName')
  const emailRaw = field(form, 'email', 254).toLowerCase()
  if (!firstName) throw new StoreInputError('Renseignez le prénom.')
  if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) throw new StoreInputError('Vérifiez l’adresse e-mail.')
  const paidCents = eurosToCents(field(form, 'paid'))
  const manualGiftCents = eurosToCents(field(form, 'gift'))
  const giftCode = field(form, 'giftCardCode', 80)
  const staffNote = field(form, 'note', 2000)
  const typedTotal = field(form, 'total')
  const { docs: [date] } = await payload.find({
    collection: 'sessions', user, overrideAccess: false, depth: 1, limit: 1,
    context: { skipRemainingSeats: true },
    where: { id: { equals: session }, _status: { equals: 'published' }, startsAt: { greater_than: new Date().toISOString() }, state: { not_equals: 'cancelled' } },
  })
  const workshop = date?.workshop
  if (!workshop || typeof workshop !== 'object' || workshop._status !== 'published') {
    throw new StoreInputError('Cette date n’est plus proposée à la réservation.')
  }
  const price = typeof workshop.priceCents === 'number' ? workshop.priceCents : null
  const title = typeof workshop.title === 'string' ? workshop.title : ''
  let childFirstNames: string | undefined
  try {
    childFirstNames = childFirstNamesForBooking(
      title,
      participants,
      form.getAll('childFirstName').filter((item): item is string => typeof item === 'string'),
    )
  } catch (error) {
    throw new StoreInputError(error instanceof ChildNamesError ? error.message : 'Indiquez le prénom de chaque enfant.')
  }
  const totalCents = typedTotal ? eurosToCents(typedTotal) : price != null ? price * participants : paidCents
  let quote: Awaited<ReturnType<typeof quoteGiftCardForSession>> | null = null
  if (giftCode) {
    try {
      quote = await quoteGiftCardForSession(payload, user, {
        sessionId: session,
        code: giftCode,
        totalCents,
        paidCents,
        manualGiftCents,
        rateKey: String(user.id),
      })
    } catch (error) {
      throw new StoreInputError(error instanceof GiftCardUseError ? error.message : 'Ce code n’est pas utilisable.')
    }
  }
  const cardCents = quote?.applicableCents ?? 0
  // La confirmation du débit ajoute le montant de la carte à giftCents. Ici, seulement le bon saisi à la main.
  const giftCents = manualGiftCents
  let balanceCents: number
  try {
    balanceCents = remainderAfterGift(totalCents, paidCents, giftCents)
  } catch (error) {
    throw new StoreInputError(error instanceof GiftAmountError ? error.message : 'Les montants ne peuvent pas être négatifs.')
  }
  const reservationData = {
    session, participants, firstName, lastName: lastName || undefined, email: emailRaw || undefined, phone: field(form, 'phone') || undefined,
    status: 'confirmed' as const, origin: 'manual' as const,
    paymentStatus: collectedPaymentStatus(paidCents, balanceCents),
    payOnSite: false,
    totalCents, paidCents, giftCents, balanceCents,
    staffNote: staffNote || undefined,
    ...(childFirstNames ? { childFirstNames } : {}),
  }
  const created = await payload.create({
    collection: 'reservations', user, overrideAccess: false, depth: 0,
    context: quote ? { holdConfirmationEmail: true } : undefined,
    data: quote ? { ...reservationData, giftCard: quote.cardId, giftCardCents: cardCents } as typeof reservationData : reservationData,
  })
  if (quote) {
    try {
      await redeemGiftCardAtConfirmation(payload, {
        cardId: quote.cardId,
        cents: cardCents,
        reservationId: created.id,
      })
    } catch (error) {
      await payload.delete({
        collection: 'reservations', id: created.id, user, overrideAccess: false,
        context: { skipCapacityGuard: true, holdConfirmationEmail: true },
      }).catch(() => undefined)
      throw new StoreInputError(error instanceof GiftCardUseError || error instanceof StoreInputError
        ? error.message
        : 'La carte n’a pas été débitée. La réservation n’a pas été conservée.')
    }
    const saved = await payload.findByID({
      collection: 'reservations', id: created.id, depth: 0, overrideAccess: true,
    }).catch(() => created)
    const paidAfterCard = typeof saved.paidCents === 'number' ? saved.paidCents : paidCents
    const balanceAfterCard = typeof saved.balanceCents === 'number' ? saved.balanceCents : balanceCents
    const statusAfterCard = collectedPaymentStatus(paidAfterCard, balanceAfterCard)
    if (statusAfterCard !== saved.paymentStatus) {
      await payload.update({
        collection: 'reservations', id: created.id, user, overrideAccess: false, depth: 0,
        context: { skipCapacityGuard: true },
        data: { paymentStatus: statusAfterCard },
      })
      saved.paymentStatus = statusAfterCard
    }
    await notifyManualConfirmation({
      doc: saved,
      operation: 'create',
      req: { payload },
    })
  }
  const giftNote = manualGiftCents > 0 ? ` Bon cadeau : ${formatEuros(manualGiftCents)}.` : ''
  const cardNote = quote ? ` ${describeGiftQuote(quote)}` : ''
  const due = balanceCents === 0
    ? ' Rien à encaisser.'
    : ` Reste à payer : ${formatEuros(balanceCents)}.`
  return `La réservation est confirmée.${giftNote}${cardNote}${quote ? '' : due}`
}

/** Complète l’adresse d’une réservation déjà enregistrée. L’envoi part ensuite, une seule fois. */
export async function completeReservationEmail(payload: Payload, user: TypedUser, form: FormData) {
  const id = positiveInteger(field(form, 'reservation'), 'Réservation introuvable.')
  const emailRaw = field(form, 'email', 254).toLowerCase()
  if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    throw new StoreInputError('Vérifiez l’adresse e-mail.')
  }
  const current = await payload.findByID({
    collection: 'reservations',
    id,
    depth: 0,
    user,
    overrideAccess: false,
  }).catch(() => null)
  if (!current) throw new StoreInputError('Réservation introuvable.')
  if (typeof current.email === 'string' && current.email.trim()) {
    throw new StoreInputError('Cette réservation a déjà une adresse e-mail. Ouvrez la fiche pour la modifier.')
  }
  await payload.update({
    collection: 'reservations',
    id,
    user,
    overrideAccess: false,
    depth: 0,
    data: { email: emailRaw },
  })
  return 'Adresse enregistrée. La confirmation part vers le client si elle n’était pas déjà envoyée.'
}

export function readStockAdjustment(form: FormData) {
  const product = positiveInteger(field(form, 'product'), 'Choisissez un produit.')
  const amount = positiveInteger(field(form, 'quantity'), 'Indiquez une quantité entière supérieure à zéro.')
  const direction = field(form, 'direction')
  if (direction !== 'add' && direction !== 'remove') throw new StoreInputError('Choisissez le sens du mouvement.')
  return { product, delta: direction === 'add' ? amount : -amount }
}
