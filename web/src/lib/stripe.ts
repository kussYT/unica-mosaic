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

export const siteUrl = () => {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'http://127.0.0.1:3000'
  return raw.replace(/\/$/, '')
}
