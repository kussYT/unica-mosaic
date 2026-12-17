/**
 * Exemplaires clients, données fictives, aucun enregistrement.
 * Destinataire unique imposé. Le courrier atelier n’est pas envoyé.
 */
import { sendGiftCardEmails } from '../src/lib/gift-card-mail.ts'
import { defaultArrivalNotice } from '../src/lib/arrival.ts'
import { sendBookingEmails } from '../src/lib/mail.ts'
import { sendKitOrderEmails } from '../src/lib/order-mail.ts'

const TO = 'mariusfranck20@gmail.com'
if (process.env.DEMO_TO && process.env.DEMO_TO !== TO) {
  throw new Error('Destinataire refusé.')
}

const base = {
  toCustomer: TO,
  firstName: 'Camille',
  lastName: 'Martin',
  whenLabel: 'samedi 20 décembre 2026, 14:00 – 16:00',
  startsAt: '2026-12-20T13:00:00.000Z',
  place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
  participants: 2,
  arrivalLeadMinutes: 15,
  arrivalNotice: defaultArrivalNotice,
  reservationId: 'exemple',
  phone: '06 00 00 00 00',
}
const onlyCustomer = { customer: true, staff: false }
const prefix = '[Exemple] '

const sent: string[] = []
const note = async (name: string, ok: boolean, detail?: string) => {
  sent.push(`${ok ? 'accepté' : 'refusé'} — ${name}${detail ? ` — ${detail}` : ''}`)
}

const booking = async (name: string, extra: Record<string, unknown>) => {
  const result = await sendBookingEmails({ ...base, ...extra, subjectPrefix: prefix }, onlyCustomer)
  await note(name, result.customer.sent === true, result.customer.reason)
}

await booking('réservation payée', {
  workshopTitle: 'Dimanche Café Mosaïque',
  paidCents: 3800,
  balanceCents: 0,
  totalCents: 3800,
  paymentStatus: 'paid',
})
await booking('acompte', {
  workshopTitle: 'Atelier Numéro Maison',
  paidCents: 2000,
  balanceCents: 4000,
  totalCents: 6000,
  paymentStatus: 'partial',
})
await booking('règlement à l’atelier', {
  workshopTitle: 'Atelier Numéro Maison',
  paidCents: 0,
  balanceCents: 6000,
  totalCents: 6000,
  paymentStatus: 'unpaid',
  confirmationTone: 'workshop',
})
await booking('inscription manuelle', {
  workshopTitle: 'Dimanche Café Mosaïque',
  paidCents: 3800,
  balanceCents: 0,
  totalCents: 3800,
  paymentStatus: 'paid',
  confirmationTone: 'reserved',
})
await booking('Pixel Kids', {
  workshopTitle: 'Atelier PIXEL KIDS',
  childFirstNames: 'Léa\nNoah',
  paidCents: 7000,
  balanceCents: 0,
  totalCents: 7000,
  paymentStatus: 'paid',
  tone: 'azure',
})
await booking('Recolle-toi meuf', {
  workshopTitle: 'AFTERWORK Recolle-toi meuf',
  paidCents: 4500,
  balanceCents: 0,
  totalCents: 4500,
  paymentStatus: 'paid',
})
await booking('carte cadeau couvre la séance', {
  workshopTitle: 'Atelier PIXEL KIDS',
  paidCents: 0,
  balanceCents: 0,
  totalCents: 3500,
  giftCents: 3500,
  giftCardCents: 3500,
  paymentStatus: 'paid',
  confirmationTone: 'reserved',
})
await booking('complément après carte', {
  workshopTitle: 'Atelier PIXEL KIDS',
  paidCents: 1500,
  balanceCents: 0,
  totalCents: 3500,
  giftCents: 2000,
  giftCardCents: 2000,
  paymentStatus: 'paid',
})

const expires = new Date('2027-06-17T10:00:00.000Z').toISOString()
const gift = async (name: string, card: Parameters<typeof sendGiftCardEmails>[0], kinds: Array<'buyer' | 'card'>) => {
  const rows = await sendGiftCardEmails(card, { kinds, redirectTo: TO, subjectPrefix: prefix, force: true })
  await note(name, rows.every((row) => row.status === 'sent'), rows.map((row) => row.detail).filter(Boolean).join(' '))
}
await gift('carte atelier — acheteur', {
  code: 'EXEMPLE-ATELIER',
  theme: 'kids',
  kind: 'workshop',
  workshopTitle: 'Atelier PIXEL KIDS',
  amountCents: 3500,
  buyerName: 'Camille Martin',
  buyerEmail: TO,
  fromName: 'Camille',
  recipientName: 'Léa',
  expiresAt: expires,
  paidCents: 3500,
  handTo: 'buyer',
}, ['buyer'])
await gift('carte montant libre — acheteur', {
  code: 'EXEMPLE-MONTANT',
  theme: 'adults',
  kind: 'amount',
  amountCents: 5000,
  buyerName: 'Camille Martin',
  buyerEmail: TO,
  fromName: 'Camille',
  recipientName: 'Noah',
  expiresAt: expires,
  paidCents: 5000,
  handTo: 'buyer',
}, ['buyer'])
await gift('réception Kids avec PDF', {
  code: 'EXEMPLE-KIDS',
  theme: 'kids',
  kind: 'workshop',
  workshopTitle: 'Atelier PIXEL KIDS',
  buyerName: 'Camille Martin',
  fromName: 'Camille',
  recipientName: 'Léa',
  deliveryEmail: TO,
  message: 'Pour un moment rien qu’à toi.',
  expiresAt: expires,
  handTo: 'recipient',
}, ['card'])
await gift('réception Adultes avec PDF', {
  code: 'EXEMPLE-ADULTES',
  theme: 'adults',
  kind: 'amount',
  amountCents: 5000,
  buyerName: 'Camille Martin',
  fromName: 'Camille',
  recipientName: 'Noah',
  deliveryEmail: TO,
  expiresAt: expires,
  handTo: 'recipient',
}, ['card'])

const kit = await sendKitOrderEmails(
  { toCustomer: TO, firstName: 'Camille', lastName: 'Martin', kitTitle: 'Kit mosaïque', quantity: 1, paidCents: 4500 },
  onlyCustomer,
)
await note('commande boutique', kit.customer.sent === true, kit.customer.reason)

console.log(sent.join('\n'))
if (sent.some((line) => line.startsWith('refusé'))) process.exit(1)
