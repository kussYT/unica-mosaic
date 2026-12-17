import type { Payload, PayloadRequest } from 'payload'

import { resendReservationEmails } from '@/lib/stripe-fulfillment'

type ReservationSnap = {
  id?: number | string
  origin?: string | null
  status?: string | null
  email?: string | null
  customerEmailSent?: boolean | null
}

const address = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/**
 * Confirmation manuelle : un envoi à la confirmation si l’adresse est là,
 * ou au moment où Marie la complète. Jamais si la confirmation est déjà partie.
 * Les mises à jour internes (cases d’envoi) passent avec skipCapacityGuard.
 */
export async function notifyManualConfirmation(args: {
  doc: ReservationSnap | null | undefined
  previousDoc?: ReservationSnap | null
  operation: string
  req: Pick<PayloadRequest, 'payload'> | { payload: Payload }
  context?: Record<string, unknown>
}) {
  const doc = args.doc
  if (!doc || args.context?.skipCapacityGuard || args.context?.holdConfirmationEmail) return doc
  if (doc.origin !== 'manual' || doc.status !== 'confirmed') return doc
  if (doc.customerEmailSent === true) return doc
  const email = address(doc.email)
  if (!email) return doc
  const justConfirmed = args.operation === 'create' || args.previousDoc?.status !== 'confirmed'
  const emailJustAdded = args.operation === 'update' && !address(args.previousDoc?.email)
  if (!justConfirmed && !emailJustAdded) return doc
  try {
    const result = await resendReservationEmails(args.req.payload, doc.id as number | string)
    const accepted = result.status === 200 && result.body.customerSent === true
    if (accepted) {
      console.info(
        `Confirmation manuelle acceptée par Resend pour la réservation ${doc.id}. La livraison n’est pas confirmée ici.`,
      )
    } else {
      console.error(`Confirmation manuelle non envoyée (${result.body.message}).`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'erreur inconnue'
    console.error(`Confirmation manuelle non envoyée (${message}).`)
  }
  return doc
}
