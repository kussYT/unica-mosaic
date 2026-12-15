/**
 * Aperçu unique des trois courriers, vers l’adresse de test.
 * Code fictif TEST-APERCU : il n’est pas créé en base.
 * Le message de livraison kids et celui des adultes portent chacun leur PDF.
 */
import { sendGiftCardEmails, type GiftCardMailCard } from '../src/lib/gift-card-mail'

const previewTo = 'mariusfranck20@gmail.com'
if (previewTo !== 'mariusfranck20@gmail.com') throw new Error('Aperçu refusé.')
const code = 'TEST-APERCU'

const card = (theme: 'kids' | 'adults'): GiftCardMailCard => ({
  code,
  theme,
  kind: 'workshop',
  workshopTitle: 'Atelier',
  workshopTone: theme === 'kids' ? 'pink' : 'plum',
  buyerName: 'Marius',
  buyerEmail: previewTo,
  recipientName: 'Camille',
  fromName: 'Marius',
  deliveryEmail: previewTo,
  message: 'Un moment à l’atelier, pour le plaisir de composer.',
  howToUse: 'Présentez cette carte à l’atelier. Marie la reconnaît grâce au code.',
  expiresAt: null,
})

const kids = card('kids')
const adults = card('adults')

const prefix = '[Aperçu] carte cadeau — '
const buyer = await sendGiftCardEmails(kids, { kinds: ['buyer'], redirectTo: previewTo, subjectPrefix: prefix })
const cardKids = await sendGiftCardEmails(kids, { kinds: ['card'], redirectTo: previewTo, subjectPrefix: `${prefix}kids — ` })
const cardAdults = await sendGiftCardEmails(adults, { kinds: ['card'], redirectTo: previewTo, subjectPrefix: `${prefix}adultes — ` })
const staff = await sendGiftCardEmails(adults, { kinds: ['staff'], redirectTo: previewTo, subjectPrefix: prefix })

const lines = [...buyer, ...cardKids, ...cardAdults, ...staff].map((row) => `${row.kind} ${row.status} ${row.resendId} ${row.detail} -> ${row.recipient}`)
console.log(lines.join('\n'))
