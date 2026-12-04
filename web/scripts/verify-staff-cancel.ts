/**
 * Annulation staff, Stripe simulé. Aucune clé Stripe n’est lue ni appelée.
 */
import { canCancelBooking, signBookingCancellation } from '../src/lib/booking-cancel.ts'
import { formatEuros } from '../src/lib/calendar.ts'
import {
  applyStaffCancellation,
  cancellationIdempotencyKey,
  CANCELLATION_REFUSED,
  LOCAL_CANCEL_NOTE,
  planStaffCancellation,
  refundSavedFailedMessage,
} from '../src/lib/staff-registration-cancel.ts'
import { refundCollectedAmount, StripeRefundRefused } from '../src/lib/stripe-refund.ts'

delete process.env.STRIPE_SECRET_KEY
delete process.env.STRIPE_WEBHOOK_SECRET

const failures: string[] = []
const assert = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const secret = 'jeton-checkout-inchange'
const token = signBookingCancellation(12, secret)
assert(canCancelBooking('12', token, secret), 'canCancelBooking accepte encore le jeton Checkout')
assert(!canCancelBooking('12', token, 'autre-secret'), 'canCancelBooking refuse un autre secret')

type Status = 'pending' | 'held' | 'confirmed' | 'expired' | 'cancelled'

type Row = {
  id: number
  sessionId: number
  participants: number
  status: Status
  heldUntil: string | null
  paidCents: number | null
  balanceCents: number
  totalCents: number
  stripePaymentIntentId: string | null
  adminNote: string | null
  cancelledAt: string | null
  paymentStatus: string
}

const occupies = (row: Row, now: Date) => {
  if (row.status === 'confirmed') return true
  if (row.status === 'held' && row.heldUntil && new Date(row.heldUntil).getTime() > now.getTime()) return true
  return false
}

const occupied = (rows: Row[], sessionId: number, now: Date) =>
  rows.filter((row) => row.sessionId === sessionId && occupies(row, now))
    .reduce((sum, row) => sum + row.participants, 0)

type RefundCall = { paymentIntentId: string; amountCents: number; idempotencyKey: string }

const run = async (row: Row, rows: Row[], actor: unknown, refundImpl: (call: RefundCall) => Promise<{ id: string; amountCents: number }>) => {
  const calls: RefundCall[] = []
  let saves = 0
  let syncs = 0
  const now = new Date('2026-06-01T10:00:00.000Z')
  const result = await applyStaffCancellation({
    actor,
    reservation: row,
    now,
    refund: async (request) => {
      calls.push(request)
      return refundImpl(request)
    },
    save: async (data) => {
      saves += 1
      row.status = data.status
      row.cancelledAt = data.cancelledAt
      row.adminNote = data.adminNote
    },
    syncSeats: async () => {
      syncs += 1
    },
  })
  return { result, calls, saves, syncs, occupied: occupied(rows, row.sessionId, now) }
}

const staff = { role: 'editor' as const }
const future = '2026-06-01T12:00:00.000Z'

const unpaidRows: Row[] = [
  {
    id: 7,
    sessionId: 3,
    participants: 2,
    status: 'confirmed',
    heldUntil: null,
    paidCents: 0,
    balanceCents: 9000,
    totalCents: 9000,
    stripePaymentIntentId: null,
    adminNote: 'Inscription au comptoir.',
    cancelledAt: null,
    paymentStatus: 'unpaid',
  },
  {
    id: 8,
    sessionId: 3,
    participants: 1,
    status: 'confirmed',
    heldUntil: null,
    paidCents: 0,
    balanceCents: 4500,
    totalCents: 4500,
    stripePaymentIntentId: null,
    adminNote: null,
    cancelledAt: null,
    paymentStatus: 'unpaid',
  },
]
const beforeUnpaid = occupied(unpaidRows, 3, new Date('2026-06-01T10:00:00.000Z'))
assert(beforeUnpaid === 3, 'La session de contrôle occupe 3 places avant annulation')
const unpaid = await run(unpaidRows[0], unpaidRows, staff, async () => {
  throw new Error('Stripe ne doit pas être appelé')
})
assert(unpaid.result.ok === true, 'L’inscription manuelle non payée s’annule')
assert(unpaid.calls.length === 0, 'Aucun remboursement si paidCents est 0')
assert(unpaid.saves === 1 && unpaid.syncs === 1, 'L’annulation impayée est enregistrée et les places sont recalculées')
assert(unpaidRows[0].status === 'cancelled', 'Le statut passe à cancelled')
assert(unpaidRows[0].paymentStatus === 'unpaid' && unpaidRows[0].paidCents === 0, 'Le paiement impayé reste à zéro')
assert(unpaid.occupied === 1, 'Les 2 places de l’inscription annulée sont libérées, l’autre inscription reste')
assert(unpaidRows[0].adminNote?.endsWith(LOCAL_CANCEL_NOTE) === true, 'La note dit qu’aucun paiement n’est à rembourser')
assert(unpaidRows[0].adminNote?.includes('Inscription au comptoir.') === true, 'La note existante est conservée')
assert(unpaid.result.ok && !unpaid.result.message.includes('Remboursement Stripe'), 'Aucun remboursement n’est annoncé')

const paidRow: Row = {
  id: 4,
  sessionId: 9,
  participants: 2,
  status: 'confirmed',
  heldUntil: null,
  paidCents: 2000,
  balanceCents: 7000,
  totalCents: 9000,
  stripePaymentIntentId: 'pi_acompte',
  adminNote: null,
  cancelledAt: null,
  paymentStatus: 'paid',
}
const depositPlan = planStaffCancellation(paidRow)
assert(depositPlan.kind === 'refund' && depositPlan.amountCents === 2000, 'Le plan rembourse paidCents, pas le solde')
assert(depositPlan.kind === 'refund' && depositPlan.amountCents !== paidRow.balanceCents, 'Le solde restant n’est pas le montant du remboursement')
const paid = await run(paidRow, [paidRow], staff, async (request) => ({ id: 're_acompte', amountCents: request.amountCents }))
assert(paid.result.ok === true, 'L’inscription payée s’annule après remboursement')
assert(paid.calls.length === 1, 'Un seul appel de remboursement')
assert(paid.calls[0]?.amountCents === 2000, 'Stripe est appelé avec 2000 centimes encaissés')
assert(paid.calls[0]?.amountCents !== 7000 && paid.calls[0]?.amountCents !== 9000, 'Ni le solde ni le total ne partent à Stripe')
assert(paid.calls[0]?.paymentIntentId === 'pi_acompte', 'Le PaymentIntent enregistré est celui du remboursement')
assert(paid.calls[0]?.idempotencyKey === cancellationIdempotencyKey(4, 2000), 'La clé d’idempotence est stable pour cette inscription et ce montant')
assert(paidRow.status === 'cancelled' && paid.occupied === 0, 'La place payée est libérée après succès')
assert(paidRow.paidCents === 2000 && paidRow.paymentStatus === 'paid', 'paidCents n’est pas réécrit')
assert(paidRow.adminNote?.includes(`Remboursement Stripe de ${formatEuros(2000)}`) === true, 'La note indique le montant remboursé')
assert(paidRow.adminNote?.includes(formatEuros(7000)) === false, 'La note n’annonce pas le solde comme remboursé')
assert(paidRow.adminNote?.includes('re_acompte') === true && paidRow.adminNote?.includes('pi_acompte') === true, 'La note cite le refund et le payment_intent')
assert(paid.result.ok && paid.result.message.includes(formatEuros(2000)), 'L’écran annonce le montant remboursé')

let stripeParams: { payment_intent?: string; amount?: number } | null = null
let stripeOptions: { idempotencyKey?: string } | null = null
const refunded = await refundCollectedAmount(
  {
    refunds: {
      create: async (params, options) => {
        stripeParams = params
        stripeOptions = options
        return { id: 're_direct', amount: params.amount, status: 'succeeded', payment_intent: params.payment_intent }
      },
    },
  },
  { paymentIntentId: 'pi_direct', amountCents: 2000, idempotencyKey: 'unica-annulation-4-2000' },
)
assert(refunded.amountCents === 2000 && refunded.id === 're_direct', 'refundCollectedAmount renvoie le montant encaissé')
assert(stripeParams?.amount === 2000 && stripeParams?.payment_intent === 'pi_direct', 'L’appel Stripe ne contient que le PaymentIntent et paidCents')
assert(stripeParams != null && !('balance' in stripeParams) && Object.keys(stripeParams).length === 2, 'Aucun autre montant n’est envoyé à Stripe')
assert(stripeOptions?.idempotencyKey === 'unica-annulation-4-2000', 'L’idempotence est passée à Stripe')

const pendingRefund = await refundCollectedAmount(
  { refunds: { create: async (params) => ({ id: 're_pending', amount: params.amount, status: 'pending', payment_intent: params.payment_intent }) } },
  { paymentIntentId: 'pi_pending', amountCents: 1500, idempotencyKey: 'cle-pending' },
)
assert(pendingRefund.amountCents === 1500, 'Un remboursement Stripe pending est accepté')

let refused = false
try {
  await refundCollectedAmount(
    { refunds: { create: async () => { throw new Error('card_error') } } },
    { paymentIntentId: 'pi_refuse', amountCents: 2000, idempotencyKey: 'cle-refuse' },
  )
} catch (error) {
  refused = error instanceof StripeRefundRefused
}
assert(refused, 'Une erreur Stripe devient un refus de remboursement')

let wrongAmount = false
try {
  await refundCollectedAmount(
    { refunds: { create: async () => ({ id: 're_wrong', amount: 7000, status: 'succeeded', payment_intent: 'pi_wrong' }) } },
    { paymentIntentId: 'pi_wrong', amountCents: 2000, idempotencyKey: 'cle-wrong' },
  )
} catch (error) {
  wrongAmount = error instanceof StripeRefundRefused
}
assert(wrongAmount, 'Un montant Stripe différent de paidCents est refusé')

const failedStripe: Row = {
  id: 11,
  sessionId: 9,
  participants: 1,
  status: 'confirmed',
  heldUntil: null,
  paidCents: 4500,
  balanceCents: 0,
  totalCents: 4500,
  stripePaymentIntentId: 'pi_echec',
  adminNote: 'Déjà noté.',
  cancelledAt: null,
  paymentStatus: 'paid',
}
const beforeFail = occupied([failedStripe], 9, new Date('2026-06-01T10:00:00.000Z'))
const failed = await run(failedStripe, [failedStripe], staff, async () => {
  throw new StripeRefundRefused()
})
assert(failed.result.ok === false && failed.result.message === CANCELLATION_REFUSED, 'L’écran dit que l’annulation n’a pas été faite')
assert(failedStripe.status === 'confirmed' && failedStripe.cancelledAt == null, 'Un refus Stripe laisse l’inscription confirmée')
assert(failed.saves === 0 && failed.syncs === 0, 'Rien n’est écrit ni recalculé si Stripe refuse')
assert(failed.occupied === beforeFail && beforeFail === 1, 'La place reste occupée si Stripe refuse')
assert(failedStripe.adminNote === 'Déjà noté.', 'La note n’annonce pas un remboursement absent')
assert(failedStripe.paymentStatus === 'paid', 'Le statut de paiement n’est pas marqué remboursé')

const failedStatus: Row = { ...failedStripe, id: 12, adminNote: null, status: 'confirmed' }
const failedObject = await run(failedStatus, [failedStatus], { role: 'admin' }, async () => ({ id: 're_failed', amountCents: 4500 }))
// Le mock ci-dessus réussit. Le statut failed est couvert par refundCollectedAmount :
let failedRefund = false
try {
  await refundCollectedAmount(
    { refunds: { create: async (params) => ({ id: 're_failed', amount: params.amount, status: 'failed', payment_intent: params.payment_intent }) } },
    { paymentIntentId: 'pi_status', amountCents: 4500, idempotencyKey: 'cle-status' },
  )
} catch (error) {
  failedRefund = error instanceof StripeRefundRefused
}
assert(failedRefund, 'Un refund Stripe au statut failed est un refus')
assert(failedObject.result.ok === true, 'Le contrôle admin suit le même chemin de succès')

const zeroWithIntent: Row = {
  id: 15,
  sessionId: 2,
  participants: 1,
  status: 'held',
  heldUntil: future,
  paidCents: 0,
  balanceCents: 4500,
  totalCents: 4500,
  stripePaymentIntentId: 'pi_non_encaisse',
  adminNote: null,
  cancelledAt: null,
  paymentStatus: 'pending',
}
const heldBefore = occupied([zeroWithIntent], 2, new Date('2026-06-01T10:00:00.000Z'))
assert(heldBefore === 1, 'La retenue active occupe une place')
const held = await run(zeroWithIntent, [zeroWithIntent], staff, async () => {
  throw new Error('pas de remboursement')
})
assert(held.calls.length === 0 && held.result.ok === true, 'paidCents à 0 n’appelle pas Stripe, même avec un PaymentIntent')
assert(held.occupied === 0, 'Annuler la retenue libère la place')

const paidWithoutIntent: Row = {
  id: 16,
  sessionId: 2,
  participants: 1,
  status: 'confirmed',
  heldUntil: null,
  paidCents: 2000,
  balanceCents: 0,
  totalCents: 2000,
  stripePaymentIntentId: null,
  adminNote: null,
  cancelledAt: null,
  paymentStatus: 'paid',
}
const missingIntent = await run(paidWithoutIntent, [paidWithoutIntent], staff, async () => {
  throw new Error('pas d’appel')
})
assert(missingIntent.calls.length === 0 && missingIntent.saves === 0, 'Sans PaymentIntent, aucun remboursement et aucune annulation')
assert(paidWithoutIntent.status === 'confirmed' && missingIntent.result.ok === false, 'L’inscription payée sans PaymentIntent reste confirmée')

for (const actor of [null, {}, { role: 'visitor' }, { role: 'customer' }]) {
  const visitorRow: Row = {
    id: 21,
    sessionId: 1,
    participants: 1,
    status: 'confirmed',
    heldUntil: null,
    paidCents: 2000,
    balanceCents: 0,
    totalCents: 2000,
    stripePaymentIntentId: 'pi_visiteur',
    adminNote: null,
    cancelledAt: null,
    paymentStatus: 'paid',
  }
  const visitor = await run(visitorRow, [visitorRow], actor, async () => ({ id: 're_visiteur', amountCents: 2000 }))
  assert(visitor.result.ok === false && visitor.result.message === CANCELLATION_REFUSED, 'Un visiteur est refusé')
  assert(visitor.calls.length === 0 && visitor.saves === 0 && visitor.syncs === 0, 'Un visiteur ne rembourse ni n’écrit')
  assert(visitorRow.status === 'confirmed' && visitor.occupied === 1, 'La place du visiteur refusé reste occupée')
}

const brokenSave: Row = {
  id: 30,
  sessionId: 1,
  participants: 1,
  status: 'confirmed',
  heldUntil: null,
  paidCents: 2000,
  balanceCents: 0,
  totalCents: 2000,
  stripePaymentIntentId: 'pi_sauve',
  adminNote: null,
  cancelledAt: null,
  paymentStatus: 'paid',
}
const saveFailed = await applyStaffCancellation({
  actor: staff,
  reservation: brokenSave,
  refund: async (request) => ({ id: 're_sauve', amountCents: request.amountCents }),
  save: async () => {
    throw new Error('écriture impossible')
  },
  syncSeats: async () => {
    throw new Error('ne doit pas recalculer')
  },
})
assert(saveFailed.ok === false && saveFailed.message === refundSavedFailedMessage, 'Un remboursement réussi sans écriture n’est pas présenté comme une annulation')
assert(brokenSave.status === 'confirmed', 'L’inscription reste confirmée si l’écriture échoue')

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Annulation staff vérifiée (Stripe simulé, sans clé)')
process.exit(0)
