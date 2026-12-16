/**
 * Fermer et rouvrir une séance de test. Base locale uniquement.
 * N’écrit pas les séances déjà présentes. Aucun appel Stripe, aucun e-mail.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { getRemainingSeats } from '../src/lib/availability.ts'
import { databaseTargetError } from '../src/lib/database-target.ts'
import { SessionClosureError, setSessionClosed } from '../src/lib/session-closure.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const stamp = Date.now()
const payload = await getPayload({ config })
let workshopId: number | string | null = null
let sessionId: number | string | null = null
const reservationIds: Array<number | string> = []

const reserve = (participants: number, name: string) => payload.create({
  collection: 'reservations',
  overrideAccess: true,
  data: {
    session: sessionId,
    firstName: name,
    lastName: 'Fermeture',
    email: `${name}-${stamp}@unica.local`,
    participants,
    status: 'confirmed',
    origin: 'manual',
    paymentMode: 'none',
    paymentStatus: 'unpaid',
    totalCents: 4500,
    paidCents: 0,
    balanceCents: 4500,
  },
})

try {
  const databaseError = databaseTargetError(process.env.DATABASE_URL || '', process.env.UNICA_RUNTIME, process.env.NODE_ENV)
  if (databaseError) throw new Error(databaseError)

  const workshop = await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    data: {
      title: 'Fermeture séance',
      slug: `fermeture-seance-${stamp}`,
      summary: 'Contrôle',
      description: 'Contrôle',
      priceCents: 4500,
      depositCents: 0,
      _status: 'published',
    },
  })
  workshopId = workshop.id

  const session = await payload.create({
    collection: 'sessions',
    overrideAccess: true,
    data: {
      workshop: workshop.id,
      startsAt: '2099-11-02T13:00:00.000Z',
      endsAt: '2099-11-02T16:00:00.000Z',
      capacity: 2,
      state: 'scheduled',
      _status: 'published',
    },
  })
  sessionId = session.id

  const first = await reserve(1, 'lea')
  reservationIds.push(first.id)
  const closedMessage = await setSessionClosed(payload, session.id, true)
  check(closedMessage.includes('fermée'), 'Le bouton ferme la séance')
  const closed = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(closed.state === 'full' && closed.manualFull === true, 'Fermer pose l’état complet et le verrou manuel')

  const refused = await reserve(1, 'noe').catch((error: unknown) => error)
  check(refused instanceof Error, 'Une séance fermée refuse une nouvelle réservation alors qu’une place reste')

  await payload.update({
    collection: 'reservations',
    id: first.id,
    overrideAccess: true,
    data: { status: 'cancelled' },
  })
  const still = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(still.state === 'full' && still.manualFull === true, 'Une place libérée ne rouvre pas une séance fermée à la main')
  check((await getRemainingSeats(payload, session.id)) === 2, 'Les deux places sont libres après l’annulation')

  const reopenedMessage = await setSessionClosed(payload, session.id, false)
  check(reopenedMessage.includes('rouverte'), 'Rouvrir est possible tant qu’il reste de la place')
  const open = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(open.state === 'scheduled' && open.manualFull !== true, 'Rouvrir retire le verrou')

  const both = await reserve(2, 'duo')
  reservationIds.push(both.id)
  const filled = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(filled.state === 'full' && filled.manualFull !== true, 'Deux places prises rendent la séance complète sans fermeture manuelle')
  const over = await reserve(1, 'trop').catch((error: unknown) => error)
  check(over instanceof Error, 'La capacité refuse un participant de plus')
  const blocked = await setSessionClosed(payload, session.id, false).catch((error: unknown) => error)
  check(blocked instanceof SessionClosureError, 'Rouvrir est refusé quand il ne reste plus de place')
  const stayed = await payload.findByID({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  })
  check(stayed.state === 'full', 'Le refus de réouverture laisse la séance complète')
} finally {
  for (const id of reservationIds) {
    await payload.delete({ collection: 'reservations', id, overrideAccess: true }).catch(() => undefined)
  }
  if (sessionId != null) {
    await payload.delete({ collection: 'sessions', id: sessionId, overrideAccess: true }).catch(() => undefined)
  }
  if (workshopId != null) {
    await payload.delete({ collection: 'workshops', id: workshopId, overrideAccess: true }).catch(() => undefined)
  }
  await payload.destroy().catch(() => undefined)
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Fermer, refuser, rouvrir seulement s’il reste de la place : vérifié.')
process.exit(0)
