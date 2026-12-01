import type { Payload, TypedUser } from 'payload'

import { formatEuros, parisDay, parisTime } from './calendar'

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
    data: { workshop, startsAt, endsAt, capacity, place: field(form, 'place') || undefined, state: 'scheduled', _status: 'published' },
  })
  return 'La date a été publiée dans le calendrier.'
}

export async function createStoreReservation(payload: Payload, user: TypedUser, form: FormData) {
  const session = positiveInteger(field(form, 'session'), 'Choisissez une date d’atelier.')
  const participants = positiveInteger(field(form, 'participants'), 'Indiquez le nombre de participants.')
  const firstName = field(form, 'firstName')
  const lastName = field(form, 'lastName')
  const email = field(form, 'email', 254).toLowerCase()
  if (!firstName || !lastName) throw new StoreInputError('Renseignez le prénom et le nom.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new StoreInputError('Vérifiez l’adresse e-mail.')
  const { docs: [date] } = await payload.find({
    collection: 'sessions', user, overrideAccess: false, depth: 1, limit: 1,
    context: { skipRemainingSeats: true },
    where: { id: { equals: session }, _status: { equals: 'published' }, startsAt: { greater_than: new Date().toISOString() }, state: { not_equals: 'cancelled' } },
  })
  const workshop = date?.workshop
  if (!workshop || typeof workshop !== 'object' || workshop._status !== 'published' || typeof workshop.priceCents !== 'number') {
    throw new StoreInputError('Cette date n’est plus proposée à la réservation.')
  }
  const totalCents = workshop.priceCents * participants
  await payload.create({
    collection: 'reservations', user, overrideAccess: false, depth: 0,
    data: { session, participants, firstName, lastName, email, phone: field(form, 'phone') || undefined,
      status: 'confirmed', origin: 'manual', paymentStatus: 'unpaid', totalCents, paidCents: 0 },
  })
  return `La réservation est confirmée. Solde à encaisser : ${formatEuros(totalCents)}.`
}

export function readStockAdjustment(form: FormData) {
  const product = positiveInteger(field(form, 'product'), 'Choisissez un produit.')
  const amount = positiveInteger(field(form, 'quantity'), 'Indiquez une quantité entière supérieure à zéro.')
  const direction = field(form, 'direction')
  if (direction !== 'add' && direction !== 'remove') throw new StoreInputError('Choisissez le sens du mouvement.')
  return { product, delta: direction === 'add' ? amount : -amount }
}
