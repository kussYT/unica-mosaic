/**
 * Branchement explicite vers feat/gift-cards-pdf-mail.
 * Remplacer le corps de ces deux fonctions par les exports du remplissage PDF
 * et de l’e-mail (mêmes arguments). Ne pas générer un nouveau code ici.
 * Ne pas marquer un envoi comme réussi sans réponse réelle du service d’e-mail.
 */

export class GiftCardDeliveryError extends Error {}

export type GiftCardPdfSource = {
  id: number | string
  code: string
  theme: 'kids' | 'adults'
  fromName?: string | null
  recipientName?: string | null
  expiresAt?: string | null
  initialCents?: number | null
}

export async function giftCardPdfBytes(_card: GiftCardPdfSource): Promise<Uint8Array> {
  throw new GiftCardDeliveryError(
    'Le PDF n’est pas encore relié à cet écran. Le code de la carte n’a pas changé.',
  )
}

export async function resendGiftCardPdf(_card: GiftCardPdfSource): Promise<{ sent: false; reason: string }> {
  return {
    sent: false,
    reason: 'L’envoi du PDF n’est pas encore relié. Aucun nouvel code, aucun e-mail n’est parti.',
  }
}
