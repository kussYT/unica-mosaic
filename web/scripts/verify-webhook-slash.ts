import { STRIPE_WEBHOOK_PATHS, trailingSlashAction } from '../src/lib/trailing-slash.ts'
import { maybeNotifyPaymentReview, paymentReviewStaffText } from '../src/lib/payment-review.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

for (const path of STRIPE_WEBHOOK_PATHS) {
  check(trailingSlashAction(path) === 'serve', `${path} est servi sans redirection`)
  check(trailingSlashAction(`${path}/`) === 'serve', `${path}/ reste servi`)
}

check(trailingSlashAction('/ateliers') === 'redirect', 'Une page publique sans slash est redirigée')
check(trailingSlashAction('/api/checkout') === 'redirect', 'Le checkout public garde le slash')
check(trailingSlashAction('/reserver/') === 'serve', 'Une URL déjà avec slash n’est pas redirigée')
check(trailingSlashAction('/favicon.ico') === 'serve', 'Un fichier n’est pas redirigé')

const text = paymentReviewStaffText({
  reservationId: 26,
  firstName: 'Test',
  lastName: 'Local',
  email: 'local@example.com',
  signaledCents: 4500,
})
check(text.includes('Paiement à vérifier'), 'Le texte pour Marie nomme l’état à vérifier')
check(text.includes('n’est pas confirmée'), 'Le texte ne confirme pas la place')
check(text.includes('n’est pas enregistré comme encaissé'), 'Le texte ne dit pas que l’argent est encaissé')
check(!/encaissé avec succès|paiement confirmé/i.test(text), 'Pas de formulation de paiement validé')

const originalFetch = globalThis.fetch
let calls = 0
globalThis.fetch = async () => {
  calls += 1
  return new Response('interdit', { status: 500 })
}
delete process.env.RESERVATION_REVIEW_NOTIFY
const quiet = await maybeNotifyPaymentReview({
  reservationId: 26,
  firstName: 'Test',
  signaledCents: 4500,
})
check(quiet.sent === false && quiet.prepared === true, 'Sans validation, la notification n’est pas envoyée')
check(calls === 0, 'Resend n’est pas appelé')
globalThis.fetch = originalFetch

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Webhooks Stripe sans slash, et notification à Marie non envoyée.')
process.exit(0)
