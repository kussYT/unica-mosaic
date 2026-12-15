/**
 * Aperçus des cartes cadeaux, uniquement vers l’adresse de test.
 * Codes fictifs : rien n’est créé en base. La date du 15 juin 2027 ne sert qu’ici.
 * GIFT_PREVIEW_DIR : écrit les corps Resend sans appeler le service.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { sendGiftCardEmails, type GiftCardMailCard } from '../src/lib/gift-card-mail'

const previewTo = 'mariusfranck20@gmail.com'
if (previewTo !== 'mariusfranck20@gmail.com') throw new Error('Aperçu refusé.')

const captureDir = process.env.GIFT_PREVIEW_DIR?.trim()
if (captureDir) {
  process.env.RESEND_API_KEY ||= 'capture'
  process.env.BOOKING_FROM_EMAIL ||= 'UNICA <capture@exemple.fr>'
  mkdirSync(captureDir, { recursive: true })
  let n = 0
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (url.includes('api.resend.com')) {
      n += 1
      const body = JSON.parse(String(init?.body || '{}')) as { subject?: string }
      const file = path.join(captureDir, `${String(n).padStart(2, '0')}.json`)
      writeFileSync(file, JSON.stringify(JSON.parse(String(init?.body || '{}')))
      )
      console.log('capture', path.basename(file), body.subject)
      return new Response(JSON.stringify({ id: 'capture' }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return realFetch(input, init)
  }
}

const expiresAt = '2027-06-15T12:00:00.000Z'
const purchasedAt = '2026-12-15T15:00:00.000Z'
const prefix = '[Aperçu] '

const base = {
  buyerName: 'Marius',
  buyerEmail: previewTo,
  fromName: 'Marius',
  expiresAt,
  purchasedAt,
  paymentLabel: 'Paiement reçu',
} satisfies Partial<GiftCardMailCard>

const kids: GiftCardMailCard = {
  ...base,
  code: 'TEST-KIDS',
  theme: 'kids',
  kind: 'workshop',
  workshopTitle: 'PIXEL KIDS',
  workshopSlug: 'pixel-kids',
  workshopTone: 'blush',
  recipientName: 'Camille',
  deliveryEmail: 'camille@exemple.fr',
  handTo: 'recipient',
  message: 'Un moment à l’atelier, pour le plaisir de composer.',
  reference: 'APERCU-KIDS',
  paidCents: undefined,
}

const adults: GiftCardMailCard = {
  ...base,
  code: 'TEST-ADULTES',
  theme: 'adults',
  kind: 'workshop',
  workshopTitle: 'Recolle-toi meuf',
  workshopSlug: 'recolle-toi-meuf',
  workshopTone: 'plum',
  recipientName: 'Camille',
  deliveryEmail: 'camille@exemple.fr',
  handTo: 'recipient',
  message: '',
  reference: 'APERCU-ADULTES',
}

const amount: GiftCardMailCard = {
  ...base,
  code: 'TEST-MONTANT',
  theme: 'adults',
  kind: 'amount',
  amountCents: 8000,
  paidCents: 8000,
  workshopTone: 'plum',
  recipientName: 'Camille',
  deliveryEmail: previewTo,
  handTo: 'buyer',
  message: '',
  reference: 'APERCU-80',
}

const longName: GiftCardMailCard = {
  ...base,
  code: 'TEST-LONG',
  theme: 'kids',
  kind: 'workshop',
  workshopTitle: 'PIXEL KIDS',
  workshopSlug: 'pixel-kids',
  workshopTone: 'blush',
  recipientName: 'Marie-Christophe Delvalée-Beaumont',
  deliveryEmail: 'camille@exemple.fr',
  handTo: 'recipient',
  reference: 'APERCU-LONG',
}

const withMessage: GiftCardMailCard = {
  ...base,
  code: 'TEST-MESSAGE',
  theme: 'adults',
  kind: 'workshop',
  workshopTitle: 'Recolle-toi meuf',
  workshopSlug: 'recolle-toi-meuf',
  workshopTone: 'plum',
  recipientName: 'Camille',
  deliveryEmail: 'camille@exemple.fr',
  handTo: 'recipient',
  message: 'Camille, j’espère que cette parenthèse te donnera le temps de jouer avec les couleurs, de casser des tesselles et de repartir avec une mosaïque qui te ressemble. Avec toute mon affection.',
  reference: 'APERCU-MESSAGE',
}

const sentToRecipient: GiftCardMailCard = {
  ...amount,
  handTo: 'recipient',
  deliveryEmail: 'camille@exemple.fr',
  code: 'TEST-MONTANT',
}

const jobs: Array<{ label: string; card: GiftCardMailCard; kinds: Array<'buyer' | 'card' | 'staff'> }> = [
  { label: 'kids', card: kids, kinds: ['card'] },
  { label: 'adultes', card: adults, kinds: ['card'] },
  { label: 'montant', card: amount, kinds: ['card'] },
  { label: 'nom-long', card: longName, kinds: ['card'] },
  { label: 'message', card: withMessage, kinds: ['card'] },
  { label: 'achat-soi', card: amount, kinds: ['buyer'] },
  { label: 'achat-beneficiaire', card: sentToRecipient, kinds: ['buyer'] },
  { label: 'marie', card: amount, kinds: ['staff'] },
]

for (const job of jobs) {
  const rows = await sendGiftCardEmails(job.card, {
    kinds: job.kinds,
    redirectTo: previewTo,
    subjectPrefix: `${prefix}${job.label} — `,
  })
  for (const row of rows) console.log(`${job.label} ${row.kind} ${row.status} ${row.resendId} ${row.detail} -> ${row.recipient}`)
}
