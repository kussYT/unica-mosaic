import type { Endpoint, PayloadRequest } from 'payload'

import { userRole } from '@/access/roles'
import { resendReservationEmails } from '@/lib/stripe-fulfillment'

const documentId = (req: PayloadRequest) => {
  const fromRoute = req.routeParams?.id
  if (typeof fromRoute === 'string' && fromRoute) return fromRoute
  if (typeof fromRoute === 'number') return String(fromRoute)
  const match = req.url?.match(/\/encaissement-sur-place\/([^/?]+)/)
  return match?.[1] ? decodeURIComponent(match[1]) : ''
}

export async function collectOnSitePayment(payload: PayloadRequest['payload'], id: string) {
  const reservation = await payload.findByID({
    collection: 'reservations',
    id,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)
  if (!reservation) return { status: 404, message: 'Réservation introuvable.' }
  if (!reservation.payOnSite || reservation.status !== 'confirmed') {
    return { status: 409, message: 'Cette action concerne une réservation confirmée à payer sur place.' }
  }
  if (reservation.paymentStatus === 'paid') {
    return { status: 200, message: 'Le paiement sur place est déjà enregistré.' }
  }
  const total = reservation.totalCents ?? 0
  const gift = reservation.giftCents ?? 0
  if (!Number.isInteger(total) || total < 1 || !Number.isInteger(gift) || gift < 0 || gift > total) {
    return { status: 409, message: 'Le montant total n’est pas confirmé. Rien n’a été marqué comme encaissé.' }
  }
  await payload.update({
    collection: 'reservations',
    id: reservation.id,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: {
      paidCents: total - gift,
      paymentStatus: 'paid',
      adminNote: [reservation.adminNote, 'Encaissement sur place confirmé.'].filter(Boolean).join('\n'),
    },
  })
  const mail = await resendReservationEmails(payload, reservation.id)
  return {
    status: 200,
    message: `Encaissement enregistré. ${mail.body.message}`,
  }
}

export const collectOnSiteEndpoint: Endpoint = {
  path: '/encaissement-sur-place/:id',
  method: 'post',
  handler: async (req) => {
    if (!userRole(req.user)) {
      return Response.json({ message: 'Action réservée au personnel.' }, { status: 403 })
    }
    const id = documentId(req)
    if (!id) return Response.json({ message: 'Réservation introuvable.' }, { status: 404 })
    try {
      const result = await collectOnSitePayment(req.payload, id)
      return Response.json({ message: result.message }, { status: result.status })
    } catch {
      return Response.json({ message: 'L’encaissement n’a pas pu être enregistré.' }, { status: 500 })
    }
  },
}
