export type PaymentChoice = 'deposit' | 'full'

export const offersDeposit = (price: number, deposit: number) => deposit > 0 && deposit < price

export function computeBookingQuote({
  participants, unitPriceCents, unitDepositCents, paymentChoice,
}: {
  participants: number
  unitPriceCents: number
  unitDepositCents: number
  paymentChoice: PaymentChoice
}) {
  if (!Number.isSafeInteger(participants) || participants < 1) {
    throw new Error('Choisissez un nombre de participants supérieur ou égal à 1.')
  }
  if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 1) {
    throw new Error('Le tarif de l’atelier n’est pas valide.')
  }
  if (!Number.isSafeInteger(unitDepositCents) || unitDepositCents < 0 || unitDepositCents > unitPriceCents) {
    throw new Error('L’acompte de l’atelier n’est pas valide.')
  }
  const totalCents = unitPriceCents * participants
  const depositCents = unitDepositCents * participants
  const chargeNowCents = paymentChoice === 'full' ? totalCents : depositCents
  if (chargeNowCents < 1) throw new Error('Le montant à payer en ligne doit être supérieur à zéro.')
  if (!Number.isSafeInteger(totalCents)) throw new Error('Le montant total dépasse la limite autorisée.')
  return { totalCents, depositCents, chargeNowCents, balanceAfterCents: totalCents - chargeNowCents }
}

export function bookingContactLink(workshop: string, startsAt: string, participants?: number) {
  const params = new URLSearchParams({ atelier: workshop, date: startsAt })
  if (participants) params.set('places', String(participants))
  return `/contact/?${params}#formulaire`
}
