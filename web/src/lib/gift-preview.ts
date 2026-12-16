import { headers } from 'next/headers'

const localHost = (host: string) =>
  host.startsWith('127.0.0.1') || host.startsWith('localhost') || host.startsWith('[::1]')

/**
 * Aperçu local seulement. N’écrit rien en base et n’ouvre pas la vente.
 * En production le paramètre `?cadeaux=1` ne change rien, même sur un hôte public.
 */
export async function giftPreviewActive() {
  if (process.env.NODE_ENV === 'production') return false
  const requestHeaders = await headers()
  const host = requestHeaders.get('host') || ''
  if (!localHost(host)) return false
  if (process.env.GIFT_CARDS_PREVIEW === '1') return true
  return requestHeaders.get('x-unica-gift-preview') === '1'
}
