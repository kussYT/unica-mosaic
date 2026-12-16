export class GiftAmountError extends Error {}

/** Reste à payer, en centimes : total − déjà payé − bon cadeau. */
export function remainderAfterGift(totalCents: number, paidCents: number, giftCents: number) {
  if (giftCents < 0 || paidCents < 0 || totalCents < 0) {
    throw new GiftAmountError('Les montants ne peuvent pas être négatifs.')
  }
  if (giftCents > totalCents) {
    throw new GiftAmountError('Le bon cadeau ne peut pas dépasser le montant total.')
  }
  const remainder = totalCents - paidCents - giftCents
  if (remainder < 0) {
    throw new GiftAmountError(
      giftCents > 0
        ? 'Le montant payé et le bon cadeau dépassent le montant total.'
        : 'Le montant payé ne peut pas dépasser le montant total.',
    )
  }
  return remainder
}

/** Statut de la fiche quand Marie a indiqué un montant déjà encaissé. */
export function collectedPaymentStatus(paidCents: number, balanceCents: number): 'unpaid' | 'partial' | 'paid' {
  if (paidCents > 0 && balanceCents === 0) return 'paid'
  if (paidCents > 0 && balanceCents > 0) return 'partial'
  return 'unpaid'
}
