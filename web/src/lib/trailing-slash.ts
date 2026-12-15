/** URLs exactes enregistrées chez Stripe, sans slash final. */
export const STRIPE_WEBHOOK_PATHS = ['/api/stripe/webhook', '/api/stripe/product-webhook'] as const

const filePath = /(?:^|\/)[^/]+\.\w+$/

/**
 * `trailingSlash: true` redirige normalement en 308.
 * Ces deux webhooks doivent être servis tels quels : Stripe ne suit pas ce 308.
 * Les autres chemins gardent la redirection.
 */
export function trailingSlashAction(pathname: string): 'serve' | 'redirect' {
  if ((STRIPE_WEBHOOK_PATHS as readonly string[]).includes(pathname)) return 'serve'
  if (pathname.endsWith('/')) return 'serve'
  if (pathname === '/.well-known' || pathname.startsWith('/.well-known/')) return 'serve'
  if (filePath.test(pathname)) return 'serve'
  return 'redirect'
}
