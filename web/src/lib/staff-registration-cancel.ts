import { userRole } from '@/access/roles'
import { formatEuros } from '@/lib/calendar'

/** Message affiché quand l’inscription reste en place. */
export const CANCELLATION_REFUSED = 'L’annulation n’a pas été faite.'

export const LOCAL_CANCEL_NOTE = 'Annulation staff. Aucun paiement à rembourser.'

export const refundSavedFailedMessage =
  'Stripe a remboursé le montant encaissé, mais l’inscription n’a pas été annulée. Relancez l’annulation : le même remboursement ne sera pas repris.'

const activeStatus = new Set(['confirmed', 'held'])

export type StaffCancellationPlan =
  | { kind: 'local'; note: string }
  | { kind: 'refund'; amountCents: number; paymentIntentId: string }
  | { kind: 'refuse' }

export type StaffReservationSnapshot = {
  id: number
  status: string
  paidCents?: number | null
  stripePaymentIntentId?: string | null
  adminNote?: string | null
}

const collectedCents = (value: unknown): number | null => {
  if (value == null || value === '') return 0
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value)
  return null
}

const paymentIntentId = (value: string | null | undefined) => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^pi_[A-Za-z0-9]+$/.test(trimmed) ? trimmed : null
}

/**
 * Décide le remboursement avant toute écriture.
 * paidCents = 0 : aucun appel Stripe.
 * paidCents > 0 : ce montant seulement, et seulement s’il existe un PaymentIntent.
 */
export function planStaffCancellation(reservation: StaffReservationSnapshot): StaffCancellationPlan {
  if (!activeStatus.has(reservation.status)) return { kind: 'refuse' }
  const amount = collectedCents(reservation.paidCents)
  if (amount == null) return { kind: 'refuse' }
  if (amount === 0) return { kind: 'local', note: LOCAL_CANCEL_NOTE }
  const intent = paymentIntentId(reservation.stripePaymentIntentId)
  if (!intent) return { kind: 'refuse' }
  return { kind: 'refund', amountCents: amount, paymentIntentId: intent }
}

export const cancellationIdempotencyKey = (reservationId: number, amountCents: number) =>
  `unica-annulation-${reservationId}-${amountCents}`

export const refundNote = (amountCents: number, paymentIntentIdValue: string, refundId: string) =>
  `Annulation staff. Remboursement Stripe de ${formatEuros(amountCents)} (payment_intent ${paymentIntentIdValue}, refund ${refundId}).`

export const appendAdminNote = (existing: string | null | undefined, line: string) => {
  const prior = typeof existing === 'string' ? existing.trim() : ''
  return prior ? `${prior}\n${line}` : line
}

export const lastStaffCancellationLine = (note: string | null | undefined) => {
  if (!note) return null
  const lines = note.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('Annulation staff.'))
  return lines.at(-1) ?? null
}

export const localSuccessMessage = 'L’inscription est annulée. La place est libérée. Aucun paiement à rembourser.'

export const refundSuccessMessage = (amountCents: number) =>
  `L’inscription est annulée. La place est libérée. Remboursement Stripe de ${formatEuros(amountCents)}.`

export const cancellationNotice = (plan: StaffCancellationPlan) => {
  if (plan.kind === 'local') return 'Aucun paiement encaissé : aucun remboursement.'
  if (plan.kind === 'refund') return `Stripe sera remboursé de ${formatEuros(plan.amountCents)} déjà encaissés.`
  return 'Le montant enregistré comme payé n’a pas de paiement Stripe à rembourser.'
}

export type StaffCancelSave = {
  status: 'cancelled'
  cancelledAt: string
  adminNote: string
}

export async function applyStaffCancellation(input: {
  actor: unknown
  reservation: StaffReservationSnapshot
  refund: (request: { paymentIntentId: string; amountCents: number; idempotencyKey: string }) => Promise<{ id: string; amountCents: number }>
  save: (data: StaffCancelSave) => Promise<void>
  syncSeats: () => Promise<void>
  now?: Date
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  if (!userRole(input.actor)) return { ok: false, message: CANCELLATION_REFUSED }

  const plan = planStaffCancellation(input.reservation)
  if (plan.kind === 'refuse') return { ok: false, message: CANCELLATION_REFUSED }

  const cancelledAt = (input.now ?? new Date()).toISOString()
  if (plan.kind === 'local') {
    try {
      await input.save({
        status: 'cancelled',
        cancelledAt,
        adminNote: appendAdminNote(input.reservation.adminNote, plan.note),
      })
    } catch {
      return { ok: false, message: CANCELLATION_REFUSED }
    }
    try {
      await input.syncSeats()
    } catch {
      // La réservation est déjà annulée : les places se recalculent depuis les confirmées et retenues actives.
    }
    return { ok: true, message: localSuccessMessage }
  }

  let refunded: { id: string; amountCents: number }
  try {
    refunded = await input.refund({
      paymentIntentId: plan.paymentIntentId,
      amountCents: plan.amountCents,
      idempotencyKey: cancellationIdempotencyKey(input.reservation.id, plan.amountCents),
    })
  } catch {
    return { ok: false, message: CANCELLATION_REFUSED }
  }
  if (refunded.amountCents !== plan.amountCents) return { ok: false, message: CANCELLATION_REFUSED }

  try {
    await input.save({
      status: 'cancelled',
      cancelledAt,
      adminNote: appendAdminNote(
        input.reservation.adminNote,
        refundNote(refunded.amountCents, plan.paymentIntentId, refunded.id),
      ),
    })
  } catch {
    return { ok: false, message: refundSavedFailedMessage }
  }

  try {
    await input.syncSeats()
  } catch {
    // La réservation est déjà annulée : les places se recalculent depuis les confirmées et retenues actives.
  }
  return { ok: true, message: refundSuccessMessage(refunded.amountCents) }
}
