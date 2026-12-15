import type { Endpoint, Payload, PayloadRequest } from 'payload'

import { userRole } from '@/access/roles'
import { describeResend, failureLine, type EmailActionResult } from '@/lib/email-delivery'
import { presentKitOrder, sendEmailsOnce } from '@/lib/kit-order'
import { resendReservationEmails } from '@/lib/stripe-fulfillment'

const refused = (message: string, status: number): EmailActionResult => ({
  status,
  body: { message, customerSent: false, staffSent: false },
})

const documentId = (req: PayloadRequest) => {
  const fromRoute = req.routeParams?.id
  if (typeof fromRoute === 'string' && fromRoute) return fromRoute
  if (typeof fromRoute === 'number') return String(fromRoute)
  const match = req.url?.match(/\/renvoi-email\/([^/?]+)/)
  return match?.[1] ? decodeURIComponent(match[1]) : ''
}

async function answer(req: PayloadRequest, run: (payload: Payload, id: string) => Promise<EmailActionResult>) {
  if (!userRole(req.user)) {
    return Response.json(refused('Action réservée au personnel.', 403).body, { status: 403 })
  }
  const id = documentId(req)
  if (!id) return Response.json(refused('Document introuvable.', 404).body, { status: 404 })
  try {
    const result = await run(req.payload, id)
    return Response.json(result.body, { status: result.status })
  } catch {
    return Response.json(
      refused('Le renvoi n’a pas abouti. Aucun succès d’envoi n’est enregistré.', 500).body,
      { status: 500 },
    )
  }
}

export async function resendKitOrderEmails(payload: Payload, id: number): Promise<EmailActionResult> {
  if (!Number.isSafeInteger(id)) return refused('Commande introuvable.', 404)
  const view = await presentKitOrder(payload, id)
  if (!view) return refused('Commande introuvable.', 404)
  if (view.paymentStatus !== 'paid') {
    return refused('Le renvoi concerne une commande payée. Aucun e-mail n’est parti.', 409)
  }
  const after = await sendEmailsOnce(payload, view)
  return {
    status: 200,
    body: {
      customerSent: after.customerSent,
      staffSent: after.staffSent,
      message: describeResend({
        eligible: true,
        ineligibleMessage: '',
        beforeCustomer: view.mail.customerSent,
        beforeStaff: view.mail.staffSent,
        afterCustomer: after.customerSent,
        afterStaff: after.staffSent,
        customerSuccess: 'E-mail client envoyé.',
        staffSuccess: 'E-mail atelier envoyé.',
        customerFailure: failureLine('E-mail client non envoyé', after.customerReason),
        staffFailure: failureLine('E-mail atelier non envoyé', after.staffReason),
      }),
    },
  }
}

export const reservationResendEndpoint: Endpoint = {
  path: '/renvoi-email/:id',
  method: 'post',
  handler: (req) => answer(req, (payload, id) => resendReservationEmails(payload, id, { forceCustomer: true })),
}

export const orderResendEndpoint: Endpoint = {
  path: '/renvoi-email/:id',
  method: 'post',
  handler: (req) =>
    answer(req, (payload, id) => {
      const orderId = Number(id)
      if (!Number.isSafeInteger(orderId)) return Promise.resolve(refused('Commande introuvable.', 404))
      return resendKitOrderEmails(payload, orderId)
    }),
}
