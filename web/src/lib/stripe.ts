import Stripe from 'stripe'

export const CHECKOUT_HOLD_MINUTES = 30

const secretKey = () => process.env.STRIPE_SECRET_KEY || ''

/** sk_live_ uniquement sur le serveur de production, et jamais via une valeur commitée. */
export const stripeLiveAllowed = () =>
  process.env.NODE_ENV === 'production' && process.env.STRIPE_ALLOW_LIVE === 'true'

export const stripeLiveKeyRejected = () => secretKey().startsWith('sk_live_') && !stripeLiveAllowed()

export const stripeConfigured = () => {
  const key = secretKey()
  if (key.startsWith('sk_test_')) return true
  return key.startsWith('sk_live_') && stripeLiveAllowed()
}

export const stripeCheckoutConfigured = () =>
  stripeConfigured() && Boolean(process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))

export const stripeKitCheckoutConfigured = () =>
  stripeConfigured() && Boolean(process.env.STRIPE_PRODUCT_WEBHOOK_SECRET?.startsWith('whsec_'))

export const getStripe = () => {
  if (stripeLiveKeyRejected()) {
    throw new Error(
      'Clé Stripe live refusée. Elle n’est acceptée que si NODE_ENV=production et STRIPE_ALLOW_LIVE=true.',
    )
  }
  if (!stripeConfigured()) {
    throw new Error('Configurez STRIPE_SECRET_KEY avec une clé de test (sk_test_…).')
  }
  return new Stripe(secretKey(), {
    typescript: true,
  })
}

export const siteUrl = (requestUrl?: string) => {
  const configured = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL
  if (configured) return new URL(configured).origin
  if (process.env.UNICA_RUNTIME === 'preview') return 'https://unica-preview.versatech-dev.fr'
  if (requestUrl) {
    const url = new URL(requestUrl)
    if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return url.origin
  }
  return 'http://127.0.0.1:3000'
}
