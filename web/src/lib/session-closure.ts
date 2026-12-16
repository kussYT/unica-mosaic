import type { Payload } from 'payload'

import { getOccupiedSeats } from './availability'

export class SessionClosureError extends Error {}

export async function setSessionClosed(payload: Payload, sessionId: number | string, closed: boolean) {
  const session = await payload.findByID({
    collection: 'sessions',
    id: sessionId,
    depth: 0,
    overrideAccess: true,
    context: { skipRemainingSeats: true },
  }).catch(() => null)
  if (!session) throw new SessionClosureError('Séance introuvable.')
  if (session.state === 'cancelled') {
    throw new SessionClosureError('Cette séance est annulée.')
  }

  if (!closed) {
    const capacity = typeof session.capacity === 'number' ? session.capacity : null
    if (capacity != null) {
      const occupied = await getOccupiedSeats(payload, session.id)
      if (occupied >= capacity) {
        throw new SessionClosureError('Il ne reste plus de place. La séance ne peut pas être rouverte.')
      }
    }
    if (session.manualFull !== true && session.state !== 'full') {
      return 'La séance est déjà ouverte.'
    }
    await payload.update({
      collection: 'sessions',
      id: session.id,
      overrideAccess: true,
      draft: session._status !== 'published',
      context: { skipRemainingSeats: true },
      data: { manualFull: false, state: 'scheduled' },
    })
    return 'La séance est rouverte.'
  }

  if (session.manualFull === true && session.state === 'full') {
    return 'La séance est déjà fermée à la main.'
  }
  await payload.update({
    collection: 'sessions',
    id: session.id,
    overrideAccess: true,
    draft: session._status !== 'published',
    context: { skipRemainingSeats: true },
    data: { manualFull: true, state: 'full' },
  })
  return 'La séance est fermée. Elle ne se rouvrira pas si une place se libère.'
}
