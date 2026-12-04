/**
 * Rembourse uniquement les centimes déjà encaissés sur un PaymentIntent.
 * Le solde restant n’est pas un argument : il n’a pas été encaissé.
 */

export class StripeRefundRefused extends Error {
  constructor() {
    super('Stripe a refusé le remboursement.')
    this.name = 'StripeRefundRefused'
  }
}

type CreatedRefund = {
  id: string
  amount: number
  status: string | null
  payment_intent?: string | { id: string } | null
}

export type StripeRefundClient = {
  refunds: {
    create: (
      params: { payment_intent: string; amount: number },
      options: { idempotencyKey: string },
    ) => Promise<CreatedRefund>
  }
}

const acceptedStatus = new Set(['succeeded', 'pending'])

export async function refundCollectedAmount(
  stripe: StripeRefundClient,
  input: { paymentIntentId: string; amountCents: number; idempotencyKey: string },
): Promise<{ id: string; amountCents: number }> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 1) throw new StripeRefundRefused()
  if (!input.paymentIntentId.startsWith('pi_') || !input.idempotencyKey) throw new StripeRefundRefused()

  let refund: CreatedRefund
  try {
    refund = await stripe.refunds.create(
      { payment_intent: input.paymentIntentId, amount: input.amountCents },
      { idempotencyKey: input.idempotencyKey },
    )
  } catch (error) {
    const detail = error instanceof Error ? error.message : ''
    console.error('Remboursement Stripe refusé', detail.replace(/\s+/g, ' ').trim().slice(0, 180))
    throw new StripeRefundRefused()
  }

  const returnedIntent = typeof refund.payment_intent === 'string'
    ? refund.payment_intent
    : refund.payment_intent?.id
  if (refund.amount !== input.amountCents || !acceptedStatus.has(refund.status ?? '')) {
    throw new StripeRefundRefused()
  }
  if (returnedIntent && returnedIntent !== input.paymentIntentId) throw new StripeRefundRefused()
  return { id: refund.id, amountCents: refund.amount }
}
