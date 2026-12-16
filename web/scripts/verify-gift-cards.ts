import { readFileSync } from 'node:fs'

import { GIFT_CARD_ALPHABET, generateGiftCardCode, normalizeGiftCardCode } from '../src/lib/gift-card-code.ts'
import { newGiftCode } from '../src/lib/gift-card-admin.ts'
import { MemoryGiftCardLedger, VERIFY_LIMIT, consumeVerifyAttempt } from '../src/lib/gift-card-ledger.ts'
import {
  createGiftCardPurchase,
  fulfillGiftCardCheckout,
  verifyGiftCardCode,
} from '../src/lib/gift-cards.ts'

const failures: string[] = []
const assert = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const codes = new Set<string>()
for (let index = 0; index < 30; index += 1) {
  const code = generateGiftCardCode()
  codes.add(code)
  const raw = code.replace(/-/g, '')
  assert(raw.length === 28, 'Code trop court')
  assert([...raw].every((char) => GIFT_CARD_ALPHABET.includes(char)), 'Alphabet ambigu')
  assert(normalizeGiftCardCode(code.toLowerCase()) === code, 'Normalisation')
}
assert(codes.size === 30, 'Codes non uniques sur un petit échantillon')
const counterCode = newGiftCode()
assert(normalizeGiftCardCode(counterCode) === counterCode, 'Le code créé au comptoir est débitable')
assert(normalizeGiftCardCode('abcd') === null, 'Code trop court rejeté')
assert(normalizeGiftCardCode('OOOOOOOOOOOOOOOOOOOOOOOOOOOO') === null, 'Lettres ambiguës rejetées')

const buckets = new Map<string, { start: number; count: number }>()
for (let index = 0; index < VERIFY_LIMIT; index += 1) {
  assert(consumeVerifyAttempt(buckets, 'caisse', 1_000), 'Quota de vérification')
}
assert(!consumeVerifyAttempt(buckets, 'caisse', 1_000), 'Au-delà du quota')
assert(consumeVerifyAttempt(buckets, 'caisse', 1_000 + 10 * 60 * 1000), 'Nouvelle fenêtre')

const ledger = new MemoryGiftCardLedger()
ledger.add({
  id: 'card-1',
  code: generateGiftCardCode(),
  status: 'active',
  balanceCents: 5000,
  initialCents: 5000,
  expiresAt: null,
  redemptions: [],
})

const [firstHold, secondHold] = await Promise.all([
  ledger.reserve('card-1', 5000, 'resa-1'),
  ledger.reserve('card-1', 5000, 'resa-2'),
])
const winners = [firstHold, secondHold].filter((hold) => hold !== null)
assert(winners.length === 1, 'Deux retenues simultanées du même solde')
const winner = winners[0]
if (!winner) throw new Error('retenue absente')
const spent = await ledger.confirm(winner.id)
assert(spent?.balanceCents === 0 && spent.status === 'redeemed', 'Solde à zéro après confirmation')
assert(ledger.cards.get('card-1')?.redemptions.length === 1, 'Une seule ligne d’utilisation')
assert((await ledger.confirm(winner.id)) === null, 'La même retenue ne débite pas deux fois')

ledger.add({
  id: 'card-2',
  code: 'pending-code',
  status: 'active',
  balanceCents: 4000,
  initialCents: 4000,
  expiresAt: null,
  redemptions: [],
})
const parked = await ledger.reserve('card-2', 1500, 'resa-abandon')
assert(Boolean(parked), 'Retenue avant paiement de la réservation')
assert(ledger.cards.get('card-2')?.balanceCents === 4000, 'Le solde ne baisse pas à la retenue')
assert(await ledger.release(parked!.id), 'Annulation de la retenue')
assert(ledger.cards.get('card-2')?.balanceCents === 4000, 'Abandon : aucun débit')
assert(ledger.cards.get('card-2')?.redemptions.length === 0, 'Abandon : pas d’utilisation')
assert((await ledger.confirm(parked!.id)) === null, 'Une retenue annulée ne se confirme pas')
const again = await ledger.reserve('card-2', 4000, null)
assert(Boolean(again), 'Le montant libéré peut être repris')

const unknown = await verifyGiftCardCode(
  { find: async () => ({ docs: [] }) } as never,
  { code: generateGiftCardCode() },
)
const expired = await verifyGiftCardCode(
  {
    find: async () => ({
      docs: [
        {
          id: 3,
          status: 'active',
          balanceCents: 2000,
          expiresAt: '2000-01-01T00:00:00.000Z',
          theme: 'kids',
          kind: 'amount',
        },
      ],
    }),
  } as never,
  { code: generateGiftCardCode(), now: new Date('2026-01-01T00:00:00.000Z') },
)
const empty = await verifyGiftCardCode(
  {
    find: async () => ({
      docs: [{ id: 4, status: 'active', balanceCents: 0, expiresAt: null, theme: 'adults', kind: 'amount' }],
    }),
  } as never,
  { code: generateGiftCardCode() },
)
assert(JSON.stringify(unknown) === JSON.stringify(expired) && JSON.stringify(unknown) === JSON.stringify(empty), 'Réponse identique si code invalide, vide ou expiré')
assert(unknown.ok === false && !('code' in unknown), 'Aucun code dans la réponse négative')

let updates = 0
const stored = {
  id: 9,
  status: 'pending',
  origin: 'online',
  initialCents: 8000,
  balanceCents: 8000,
  code: 'NE-DOIT-PAS-FUITER',
}
const stripePayload = {
  db: {
    pool: {
      query: async () => ({ rowCount: updates === 0 ? 1 : 0, rows: [] }),
    },
  },
  findByID: async ({ collection }: { collection: string }) => {
    if (collection !== 'gift-cards') throw new Error(`Réservation touchée (${collection})`)
    return stored
  },
  find: async ({ collection }: { collection: string }) => {
    if (collection !== 'gift-cards') throw new Error(`Liste réservation (${collection})`)
    return { docs: [] }
  },
  update: async ({ data }: { data: Record<string, unknown> }) => {
    updates += 1
    Object.assign(stored, data)
    return stored
  },
}
const session = {
  id: 'cs_test_gift',
  payment_status: 'paid',
  metadata: { purpose: 'gift-card', giftCardId: '9' },
  payment_intent: 'pi_test_gift',
}
const first = await fulfillGiftCardCheckout(stripePayload as never, session)
const second = await fulfillGiftCardCheckout(stripePayload as never, session)
const webhookSource = readFileSync(new URL('../src/lib/stripe-fulfillment.ts', import.meta.url), 'utf8')
const giftBranch = webhookSource.indexOf('isGiftCardCheckoutSession(session)')
const reservationBranch = webhookSource.indexOf('return confirmPaidReservation(payload, session)')
assert(giftBranch > 0 && giftBranch < reservationBranch, 'Le webhook traite la carte avant le flux des réservations')
assert(updates === 1, 'Le webhook ne met à jour la carte qu’une fois')
assert(stored.status === 'active', 'La carte devient active après paiement')
assert((first as { activated?: boolean }).activated === true, 'Première confirmation')
assert((second as { duplicate?: boolean }).duplicate === true, 'Second événement ignoré')
assert(!JSON.stringify(first).includes(stored.code) && !JSON.stringify(second).includes(stored.code), 'Le webhook ne renvoie pas le code')

const closed = await createGiftCardPurchase(
  { findGlobal: async () => ({ enabled: false, amounts: [] }) } as never,
  {
    theme: 'kids',
    kind: 'amount',
    amountCents: 5000,
    buyerName: 'A',
    fromName: 'A',
    deliveryEmail: 'a@exemple.fr',
  },
  { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
).then(
  () => 'ouvert',
  (error: Error) => error.message,
)
assert(closed.includes('pas ouverte'), 'Vente éteinte par défaut')

const belowMinimum = await createGiftCardPurchase(
  { findGlobal: async () => ({ enabled: true, minimumCents: 2000, amounts: [] }) } as never,
  {
    theme: 'adults',
    kind: 'amount',
    amountCents: 1500,
    buyerName: 'A',
    fromName: 'A',
    deliveryEmail: 'a@exemple.fr',
  },
  { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
).then(
  () => 'prix',
  (error: Error) => error.message,
)
assert(belowMinimum.includes('minimum'), 'Sous 20 € refusé')
const atMinimum = await createGiftCardPurchase(
  {
    findGlobal: async () => ({ enabled: true, minimumCents: 2000, amounts: [] }),
    create: async () => { throw new Error('création atteinte') },
  } as never,
  {
    theme: 'adults',
    kind: 'amount',
    amountCents: 2000,
    buyerName: 'A',
    fromName: 'A',
    deliveryEmail: 'a@exemple.fr',
  },
  { createSession: async () => { throw new Error('Stripe ne doit pas être appelé') } },
).then(
  () => 'prix',
  (error: Error) => error.message,
)
assert(atMinimum.includes('création atteinte'), '20 € atteint la création, le prix atelier n’est pas inventé')

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Cartes cadeaux : code, webhook, code invalide, double utilisation — ok')
