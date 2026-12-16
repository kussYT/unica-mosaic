import { headers } from 'next/headers'

/** Aperçu local seulement. N’écrit rien en base et n’ouvre pas la vente. */
export async function giftPreviewActive() {
  if (process.env.NODE_ENV === 'production') return false
  if (process.env.GIFT_CARDS_PREVIEW === '1') return true
  const requestHeaders = await headers()
  return requestHeaders.get('x-unica-gift-preview') === '1'
}
