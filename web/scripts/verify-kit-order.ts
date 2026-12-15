import assert from 'node:assert/strict'
import type Stripe from 'stripe'

import { kitOrderMailText, orderMailConfig, sendKitOrderEmails } from '../src/lib/order-mail.ts'
import {
  abandonKitCheckout,
  applyPaidKitCheckout,
  exceptionSentence,
  holdKitForCheckout,
  kitAmountCents,
  kitMailSentence,
  KitOrderError,
  parseKitBuyer,
  processProductStripeEvent,
  readKitForSale,
  sellableAfterHolds,
  stockAfterSale,
} from '../src/lib/kit-order.ts'
import { getSellableProductStocks } from '../src/lib/product-inventory.ts'
import { getPublishedProducts } from '../src/lib/products.ts'
import { stripeConfigured, stripeLiveKeyRejected } from '../src/lib/stripe.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const savedEnv = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  BOOKING_FROM_EMAIL: process.env.BOOKING_FROM_EMAIL,
  CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL,
  BOOKING_NOTIFY_EMAIL: process.env.BOOKING_NOTIFY_EMAIL,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_PRODUCT_WEBHOOK_SECRET: process.env.STRIPE_PRODUCT_WEBHOOK_SECRET,
}

const restoreEnv = () => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

const clearMailEnv = () => {
  delete process.env.RESEND_API_KEY
  delete process.env.BOOKING_FROM_EMAIL
  delete process.env.CONTACT_FROM_EMAIL
  delete process.env.BOOKING_NOTIFY_EMAIL
}

try {
  check(kitAmountCents(2500, 2) === 5000, 'Montant = prix enregistré × quantité')
  check(sellableAfterHolds(1, 1) === 0, 'Une retenue enlève la dernière pièce affichable')
  check(sellableAfterHolds(4, 1) === 3, 'Le stock affichable retire les retenues des autres commandes')
  check(sellableAfterHolds(1, 0) === 1, 'Sans retenue, le stock inventaire reste affichable')
  check(stockAfterSale(1, 1) === 0, 'Le dernier kit peut être vendu')
  check(stockAfterSale(0, 1) === null, 'Stock à zéro refusé')
  check(stockAfterSale(2, 3) === null, 'Pas de stock négatif')
  assert.throws(() => kitAmountCents(2500, 0), KitOrderError)
  assert.throws(() => parseKitBuyer({ productId: 1, quantity: 1, firstName: 'A', lastName: 'B', email: 'non', phone: '0600000000' }), KitOrderError)

  clearMailEnv()
  check(orderMailConfig() === null, 'Sans Resend, pas de configuration d’envoi')
  let called = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => {
    called += 1
    return new Response('{}', { status: 200 })
  }
  const missing = await sendKitOrderEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    kitTitle: 'Kit test',
    quantity: 1,
    paidCents: 2500,
  })
  check(missing.customer.sent === false && missing.staff.sent === false && called === 0, 'Sans configuration, aucun succès fictif')
  check(kitMailSentence({ customerSent: false, staffSent: false, attempted: false, configured: false }) === 'Aucun e-mail n’a été envoyé.', 'La page ne dit pas qu’un e-mail est parti')
  check(exceptionSentence('stock').includes('pas été diminué'), 'Le refus de stock est explicite')

  process.env.RESEND_API_KEY = 're_test_not_a_secret'
  process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
  process.env.BOOKING_NOTIFY_EMAIL = 'marie@example.com'
  const bodies: string[] = []
  globalThis.fetch = async (_url, init) => {
    called += 1
    const body = JSON.parse(String(init?.body))
    bodies.push(body.text)
    check(body.text.includes('Léa') && body.text.includes('Martin') && body.text.includes('Kit test'), 'Le message contient l’identité et le kit')
    check(body.text.includes('Quantité : 2'), 'Le message contient la quantité')
    check(body.text.includes('atelier') && !body.text.includes('frais de port'), 'Remise sans montant de livraison')
    return new Response('{}', { status: 200 })
  }
  const sent = await sendKitOrderEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    kitTitle: 'Kit test',
    quantity: 2,
    paidCents: 5000,
  })
  check(sent.customer.sent && sent.staff.sent && called === 2, 'Deux e-mails après configuration')
  check(bodies.length === 2 && bodies[0] === bodies[1], 'Le client et Marie reçoivent les mêmes informations')
  check(kitOrderMailText({
    toCustomer: 'client@example.com', firstName: 'Léa', lastName: 'Martin', kitTitle: 'Kit test', quantity: 2, paidCents: 5000,
  }).includes('Montant payé'), 'Le montant payé est dans le message')

  globalThis.fetch = async () => new Response('no', { status: 502 })
  const refused = await sendKitOrderEmails({
    toCustomer: 'client@example.com', firstName: 'Léa', lastName: 'Martin', kitTitle: 'Kit test', quantity: 1, paidCents: 2500,
  })
  check(!refused.customer.sent && !refused.staff.sent, 'Un refus Resend n’est pas un succès')
  globalThis.fetch = originalFetch

  process.env.STRIPE_SECRET_KEY = 'sk_live_interdit'
  check(stripeLiveKeyRejected() && !stripeConfigured(), 'sk_live_ ne débloque pas l’achat')
  process.env.STRIPE_SECRET_KEY = 'sk_test_verification'
  check(stripeConfigured() && !stripeLiveKeyRejected(), 'sk_test_ autorise le parcours de test')

  const { POST: checkoutPost } = await import('../src/app/api/boutique/checkout/route.ts')
  process.env.STRIPE_SECRET_KEY = 'sk_live_interdit'
  const live = await checkoutPost(new Request('http://127.0.0.1:3000/api/boutique/checkout/', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  }))
  check(live.status === 503, 'La route boutique refuse une clé live')

  const { POST: webhookPost } = await import('../src/app/api/stripe/product-webhook/route.ts')
  const liveHook = await webhookPost(new Request('http://127.0.0.1:3000/api/stripe/product-webhook/', { method: 'POST', body: '{}' }))
  check(liveHook.status === 503, 'Le webhook kit refuse une clé live')
  process.env.STRIPE_SECRET_KEY = 'sk_test_verification'
  delete process.env.STRIPE_PRODUCT_WEBHOOK_SECRET
  const missingSecret = await webhookPost(new Request('http://127.0.0.1:3000/api/stripe/product-webhook/', {
    method: 'POST',
    headers: { 'stripe-signature': 't=1,v1=no' },
    body: '{}',
  }))
  check(missingSecret.status === 503, 'Le webhook kit exige son propre secret')
  process.env.STRIPE_PRODUCT_WEBHOOK_SECRET = 'whsec_verification'
  const badSignature = await webhookPost(new Request('http://127.0.0.1:3000/api/stripe/product-webhook/', {
    method: 'POST',
    headers: { 'stripe-signature': 't=1,v1=no' },
    body: '{}',
  }))
  check(badSignature.status === 400, 'Une signature invalide est refusée')
} finally {
  restoreEnv()
}

const localDb = (() => {
  try {
    const db = new URL(process.env.DATABASE_URL || '')
    return ['127.0.0.1', 'localhost'].includes(db.hostname) && db.port === '5433' && db.pathname === '/unica_mosaic_local' && process.env.UNICA_RUNTIME !== 'preview'
  } catch {
    return false
  }
})()

if (!localDb) {
  if (process.env.DATABASE_URL) {
    failures.push('DATABASE_URL ne vise pas la base locale unica_mosaic_local.')
  } else {
    console.log('Base locale absente : contrôle de stock non exécuté.')
  }
} else {
  const { getPayload } = await import('payload')
  const { default: config } = await import('../src/payload.config.ts')
  const payload = await getPayload({ config })
  const stamp = Date.now()
  const orderIds: number[] = []
  let productId: number | undefined
  const stockOf = async (id: number) => {
    const { rows } = await payload.db.pool.query<{ stock: number | null }>(
      'SELECT stock FROM product_inventory WHERE product_id = $1',
      [id],
    )
    if (!rows[0]) {
      const product = await payload.findByID({ collection: 'products', id, depth: 0, overrideAccess: true })
      return Number(product.stock)
    }
    return Number(rows[0].stock)
  }
  const paidSession = (orderId: number, amount: number, quantity: number, event = `evt_${orderId}_${amount}`): Stripe.Checkout.Session => ({
    id: `cs_test_${orderId}_${amount}`,
    object: 'checkout.session',
    payment_status: 'paid',
    status: 'complete',
    currency: 'eur',
    amount_total: amount,
    metadata: {
      kind: 'mosaic-kit',
      orderId: String(orderId),
      productId: String(productId),
      quantity: String(quantity),
    },
    payment_intent: `pi_test_${orderId}`,
  }) as Stripe.Checkout.Session

  try {
    const media = await payload.find({ collection: 'media', where: { mimeType: { contains: 'image/' } }, limit: 1 })
    assert.ok(media.docs[0], 'Une image locale est nécessaire pour publier un kit de contrôle.')
    const product = await payload.create({
      collection: 'products',
      overrideAccess: true,
      data: {
        title: 'Kit de contrôle commande',
        slug: `controle-commande-${stamp}`,
        description: 'Fiche temporaire.',
        contents: 'Contrôle.',
        priceCents: 2500,
        stock: 2,
        photos: [media.docs[0].id],
        _status: 'published',
      },
    })
    productId = product.id
    await assert.rejects(readKitForSale(payload, product.id, 3), (error: unknown) => error instanceof KitOrderError && error.status === 409)
    check(await stockOf(product.id) === 2, 'Un stock insuffisant ne change rien avant le paiement')

    const createOrder = async (quantity: number) => {
      const order = await payload.create({
        collection: 'orders',
        overrideAccess: true,
        context: { kitCheckout: true },
        data: {
          product: product.id,
          quantity,
          firstName: 'Léa',
          lastName: 'Martin',
          email: `lea-${stamp}-${orderIds.length}@example.com`,
          phone: '0600000000',
          amountCents: 2500 * quantity,
          paymentStatus: 'pending',
        },
      })
      orderIds.push(order.id)
      return order
    }

    const first = await createOrder(2)
    check(await stockOf(product.id) === 2, 'La commande en attente laisse le stock intact')
    clearMailEnv()
    const paid = await applyPaidKitCheckout(payload, paidSession(first.id, 5000, 2))
    check(paid?.paymentStatus === 'paid' && paid.mail.customerSent === false && paid.mail.staffSent === false, 'Paiement accepté sans e-mail fictif')
    check(await stockOf(product.id) === 0, 'Le stock baisse au paiement, jusqu’à zéro')
    const again = await applyPaidKitCheckout(payload, paidSession(first.id, 5000, 2))
    check(again?.paymentStatus === 'paid' && await stockOf(product.id) === 0, 'Rejouer le paiement ne baisse pas le stock deux fois')

    const blocked = await createOrder(1)
    const refused = await applyPaidKitCheckout(payload, paidSession(blocked.id, 2500, 1))
    check(refused?.paymentStatus === 'exception' && refused.exceptionReason === 'stock', 'Stock insuffisant au paiement : commande non acceptée')
    check(await stockOf(product.id) === 0, 'Le stock reste à zéro')

    await payload.db.pool.query('UPDATE product_inventory SET stock = 1 WHERE product_id = $1', [product.id])
    const mismatch = await payload.create({
      collection: 'orders',
      overrideAccess: true,
      context: { kitCheckout: true },
      data: {
        product: product.id,
        quantity: 1,
        firstName: 'Léa',
        lastName: 'Martin',
        email: `lea-montant-${stamp}@example.com`,
        phone: '0600000000',
        amountCents: 2500,
        paymentStatus: 'pending',
      },
    })
    orderIds.push(mismatch.id)
    const wrong = await applyPaidKitCheckout(payload, paidSession(mismatch.id, 999, 1))
    check(wrong?.paymentStatus === 'exception' && wrong.exceptionReason === 'amount', 'Un montant différent du prix est refusé')
    check(await stockOf(product.id) === 1, 'Un montant incorrect ne change pas le stock')

    const accepted = await createOrder(1)
    const eventId = `evt_kit_${stamp}`
    const session = paidSession(accepted.id, 2500, 1)
    session.id = `cs_test_event_${stamp}`
    const event = {
      id: eventId,
      object: 'event',
      type: 'checkout.session.completed',
      data: { object: session },
    } as Stripe.Event
    const processed = await processProductStripeEvent(payload, event)
    check((processed as { paymentStatus?: string }).paymentStatus === 'paid', 'Le webhook dédié accepte le bon montant')
    check(await stockOf(product.id) === 0, 'Le webhook diminue le stock une fois')
    const duplicate = await processProductStripeEvent(payload, event)
    check((duplicate as { duplicate?: boolean }).duplicate === true && await stockOf(product.id) === 0, 'Le webhook est idempotent')

    let mailCalls = 0
    const previousFetch = globalThis.fetch
    globalThis.fetch = async () => {
      mailCalls += 1
      return new Response('{}', { status: 200 })
    }
    process.env.RESEND_API_KEY = 're_test_local'
    process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
    process.env.BOOKING_NOTIFY_EMAIL = 'marie@example.com'
    await payload.db.pool.query('DELETE FROM product_webhook_events WHERE event_id = $1', [eventId])
    await payload.db.pool.query(
      'UPDATE orders SET customer_email_sent = true, staff_email_sent = true WHERE id = $1',
      [accepted.id],
    )
    const ordersBefore = Number((await payload.db.pool.query('SELECT count(*)::int AS n FROM orders')).rows[0]?.n)
    const amountBefore = await payload.db.pool.query(
      'SELECT amount_cents::text AS amount, payment_status FROM orders WHERE id = $1',
      [accepted.id],
    )
    const callsBefore = mailCalls
    const silent = await processProductStripeEvent(payload, event)
    const ordersAfter = Number((await payload.db.pool.query('SELECT count(*)::int AS n FROM orders')).rows[0]?.n)
    const amountAfter = await payload.db.pool.query(
      'SELECT amount_cents::text AS amount, payment_status FROM orders WHERE id = $1',
      [accepted.id],
    )
    check(mailCalls === callsBefore, 'Un kit déjà payé et déjà envoyé ne renvoie aucun e-mail')
    check(ordersAfter === ordersBefore, 'Rejouer le webhook kit ne crée pas une seconde commande')
    check(
      amountAfter.rows[0]?.amount === amountBefore.rows[0]?.amount && amountAfter.rows[0]?.payment_status === 'paid',
      'Rejouer le webhook kit ne change pas le montant',
    )
    check(!('emailStillMissing' in (silent as object)), 'Un kit déjà envoyé est accepté')
    const otherEvent = { ...event, id: `${eventId}_autre` } as Stripe.Event
    const otherReplay = await processProductStripeEvent(payload, otherEvent)
    check(
      mailCalls === callsBefore && (otherReplay as { paymentStatus?: string }).paymentStatus === 'paid',
      'Un autre événement sur la même commande ne renvoie pas',
    )

    await payload.db.pool.query(
      'DELETE FROM product_webhook_events WHERE event_id = ANY($1::text[])',
      [[eventId, `${eventId}_autre`]],
    )
    await payload.db.pool.query(
      'UPDATE orders SET customer_email_sent = false, staff_email_sent = false, emails_started_at = NULL WHERE id = $1',
      [accepted.id],
    )
    globalThis.fetch = async () => new Response('no', { status: 502 })
    const missingMail = await processProductStripeEvent(payload, event)
    const stillOpen = await payload.db.pool.query(
      'SELECT event_id FROM product_webhook_events WHERE event_id = $1',
      [eventId],
    )
    check(
      (missingMail as { emailStillMissing?: boolean }).emailStillMissing === true && stillOpen.rowCount === 0,
      'Un courrier kit manqué reste retentable',
    )
    globalThis.fetch = async () => {
      mailCalls += 1
      return new Response('{}', { status: 200 })
    }
    const recovered = await processProductStripeEvent(payload, event)
    check(
      (recovered as { emailStillMissing?: boolean }).emailStillMissing !== true && mailCalls === callsBefore + 2,
      'Le nouvel essai envoie le kit une fois',
    )
    const third = await processProductStripeEvent(payload, event)
    check(
      (third as { duplicate?: boolean }).duplicate === true && mailCalls === callsBefore + 2,
      'Le troisième passage ne renvoie pas le kit',
    )
    clearMailEnv()
    globalThis.fetch = previousFetch

    const workshopEvent = {
      id: `evt_atelier_${stamp}`,
      object: 'event',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_workshop', metadata: { reservationId: '1' }, payment_status: 'paid' } },
    } as Stripe.Event
    const ignored = await processProductStripeEvent(payload, workshopEvent)
    check((ignored as { ignored?: boolean }).ignored === true, 'Un événement d’atelier est ignoré par le webhook kit')

    const race = await payload.create({
      collection: 'products',
      overrideAccess: true,
      data: {
        title: 'Kit de contrôle concurrence',
        slug: `controle-retenue-${stamp}`,
        description: 'Fiche temporaire.',
        contents: 'Contrôle.',
        priceCents: 2500,
        stock: 1,
        photos: [media.docs[0].id],
        _status: 'published',
      },
    })
    const raceProductId = race.id
    const buyer = (mark: string) => ({
      productId: raceProductId,
      quantity: 1,
      firstName: 'Léa',
      lastName: 'Martin',
      email: `lea-retenue-${stamp}-${mark}@example.com`,
      phone: '0600000000',
    })
    const sessionFor = (orderId: number, amount: number, quantity = 1): Stripe.Checkout.Session => ({
      id: `cs_test_hold_${orderId}_${amount}`,
      object: 'checkout.session',
      payment_status: 'paid',
      status: 'complete',
      currency: 'eur',
      amount_total: amount,
      metadata: {
        kind: 'mosaic-kit',
        orderId: String(orderId),
        productId: String(raceProductId),
        quantity: String(quantity),
      },
      payment_intent: `pi_test_hold_${orderId}`,
    }) as Stripe.Checkout.Session
    const sellableOf = async () => (await getSellableProductStocks(payload, [raceProductId])).get(raceProductId)

    try {
      const raced = await Promise.allSettled([
        holdKitForCheckout(payload, buyer('a')),
        holdKitForCheckout(payload, buyer('b')),
      ])
      for (const result of raced) {
        if (result.status === 'fulfilled') orderIds.push(result.value.orderId)
      }
      const won = raced.filter((result) => result.status === 'fulfilled')
      const lost = raced.filter((result) => result.status === 'rejected')
      check(won.length === 1, 'Une seule demande simultanée obtient la dernière pièce')
      const refusal = lost[0]?.status === 'rejected' ? lost[0].reason : null
      check(refusal instanceof KitOrderError && refusal.status === 409, 'L’autre demande simultanée est refusée')
      check(await stockOf(raceProductId) === 1, 'La retenue ne baisse pas le stock inventaire')
      check(await sellableOf() === 0, 'La quantité affichable retire la retenue en cours')
      const hidden = await getPublishedProducts(`controle-retenue-${stamp}`)
      check(hidden[0]?.stock === 0, 'La boutique affiche le stock inventaire moins la retenue')
      await assert.rejects(readKitForSale(payload, raceProductId, 1), (error: unknown) => error instanceof KitOrderError && error.status === 409)
      check(await stockOf(raceProductId) === 1, 'Un refus de retenue laisse l’inventaire intact')
      const winner = won[0]?.status === 'fulfilled' ? won[0].value : null
      if (winner) {
        const until = await payload.db.pool.query<{ held_until: Date | string }>(
          'SELECT held_until FROM kit_stock_holds WHERE order_id = $1 AND released_at IS NULL',
          [winner.orderId],
        )
        const heldUntil = new Date(until.rows[0]?.held_until || 0).getTime()
        check(
          heldUntil > Date.now() + 29 * 60_000 && heldUntil < Date.now() + 32 * 60_000,
          'La retenue couvre les 30 minutes du Checkout',
        )
        await payload.db.pool.query(
          `UPDATE kit_stock_holds SET held_until = NOW() - INTERVAL '1 minute' WHERE order_id = $1`,
          [winner.orderId],
        )
        check(await sellableOf() === 1, 'Une retenue échue ne compte plus')
        const next = await holdKitForCheckout(payload, buyer('c'))
        orderIds.push(next.orderId)
        check(await sellableOf() === 0 && await stockOf(raceProductId) === 1, 'La nouvelle retenue bloque la pièce sans baisser l’inventaire')
        const late = await applyPaidKitCheckout(payload, sessionFor(winner.orderId, 2500))
        check(late?.paymentStatus === 'exception' && late.exceptionReason === 'stock', 'Un paiement après expiration, sans stock libre, n’est pas accepté')
        check(await stockOf(raceProductId) === 1, 'Le stock reste à 1 et ne devient pas négatif')
        const lateAgain = await applyPaidKitCheckout(payload, sessionFor(winner.orderId, 2500))
        check(lateAgain?.paymentStatus === 'exception' && await stockOf(raceProductId) === 1, 'Rejouer l’exception ne baisse pas le stock')
        const [firstPay, secondPay] = await Promise.all([
          applyPaidKitCheckout(payload, sessionFor(next.orderId, 2500)),
          applyPaidKitCheckout(payload, sessionFor(next.orderId, 2500)),
        ])
        check(firstPay?.paymentStatus === 'paid' && secondPay?.paymentStatus === 'paid', 'Un seul paiement accepté, rejoué sans second débit')
        check(await stockOf(raceProductId) === 0 && await sellableOf() === 0, 'Le stock baisse une fois, après le paiement au prix du kit')
      }

      await payload.db.pool.query('UPDATE product_inventory SET stock = 1 WHERE product_id = $1', [raceProductId])
      const mismatched = await holdKitForCheckout(payload, buyer('montant'))
      orderIds.push(mismatched.orderId)
      const wrongAmount = await applyPaidKitCheckout(payload, sessionFor(mismatched.orderId, 999))
      check(wrongAmount?.paymentStatus === 'exception' && wrongAmount.exceptionReason === 'amount', 'Un montant différent libère la retenue sans changer le stock')
      check(await stockOf(raceProductId) === 1 && await sellableOf() === 1, 'Après un montant refusé, la pièce est de nouveau affichable')

      const cancelled = await holdKitForCheckout(payload, buyer('annulation'))
      orderIds.push(cancelled.orderId)
      check(await sellableOf() === 0, 'L’annulation part d’une pièce retenue')
      check(await abandonKitCheckout(payload, cancelled.orderId) === 'failed', 'Quitter le paiement libère la commande')
      check(await stockOf(raceProductId) === 1 && await sellableOf() === 1, 'Une annulation rend la pièce sans baisser l’inventaire')

      const settled = await holdKitForCheckout(payload, buyer('paye'))
      orderIds.push(settled.orderId)
      const paidHold = await applyPaidKitCheckout(payload, sessionFor(settled.orderId, 2500))
      check(paidHold?.paymentStatus === 'paid' && await stockOf(raceProductId) === 0, 'La retenue encore valide devient une vente au paiement')
      const replayed = await applyPaidKitCheckout(payload, sessionFor(settled.orderId, 2500))
      check(replayed?.paymentStatus === 'paid' && await stockOf(raceProductId) === 0, 'Une commande déjà payée ne décrémente pas le stock deux fois')
    } finally {
      await payload.delete({ collection: 'products', id: raceProductId, overrideAccess: true }).catch(() => null)
    }
  } finally {
    for (const id of orderIds) {
      await payload.delete({ collection: 'orders', id, overrideAccess: true }).catch(() => null)
    }
    if (productId !== undefined) await payload.delete({ collection: 'products', id: productId, overrideAccess: true }).catch(() => null)
    await payload.db.pool.query('DELETE FROM product_webhook_events WHERE event_id = ANY($1::varchar[])', [[`evt_kit_${stamp}`, `evt_kit_${stamp}_autre`, `evt_atelier_${stamp}`]]).catch(() => null)
    await payload.destroy()
  }
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log(localDb
  ? 'Commande de kit : montant, retenue, concurrence, stock en base, e-mails et webhook de test vérifiés.'
  : 'Commande de kit : montant, règle de retenue, e-mails et webhook de test vérifiés. Base locale absente.')
process.exit(0)
