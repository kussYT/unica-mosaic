/** Calcul pur, sans lecture ni débit. Le crédit n’est pas touché ici. */

export function normalizeGiftCode(raw: string) {
  return raw.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '')
}

/** Part de la carte déduite du reste, sans dépasser le solde ni le reste à payer. */
export function applicableGiftCents(balanceCents: number, remainderBeforeCard: number) {
  if (balanceCents < 0 || remainderBeforeCard < 0) return 0
  return Math.min(balanceCents, remainderBeforeCard)
}

export function cardMatchesWorkshop(kind: string, cardWorkshopId: number | null, sessionWorkshopId: number) {
  if (kind === 'amount') return true
  if (kind !== 'workshop') return false
  return cardWorkshopId != null && cardWorkshopId === sessionWorkshopId
}
