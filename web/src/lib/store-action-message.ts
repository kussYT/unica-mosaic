/** Raisons métier renvoyées telles quelles au bouton magasin. Le reste reste générique. */
export const storeBusinessErrors = [
  'Plus assez de places disponibles pour cette session.',
  'Cette session est complète.',
  'Cette session est annulée.',
  'Ce produit n’est plus publié.',
  'La quantité dépasse le stock disponible.',
  'Cette quantité dépasse le stock maximum.',
] as const

/** Texte exact affiché à Marie, ou undefined si l’erreur n’est pas une raison métier connue. */
export const storeBusinessError = (error: unknown): string | undefined => {
  const messages = error instanceof Error
    ? [error.message, error.cause instanceof Error ? error.cause.message : '']
    : []
  return storeBusinessErrors.find((value) => messages.some((detail) => detail.includes(value)))
}
