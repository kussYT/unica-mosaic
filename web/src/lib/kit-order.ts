import type { Payload } from 'payload'
import type Stripe from 'stripe'

import { formatEuros } from '@/lib/calendar'
import { orderMailConfig, sendKitOrderEmails } from '@/lib/order-mail'
import { customerCourriers, fillMail } from '@/lib/mail-template'
import { formatMoney } from '@/lib/mail'
import { sellableAfterHolds } from '@/lib/product-inventory'
import { CHECKOUT_HOLD_MINUTES, getStripe, siteUrl } from '@/lib/stripe'

export { sellableAfterHolds }

export const KIT_KIND = 'mosaic-kit'
export const KIT_HANDOVER = 'Remise à confirmer avec l’atelier. Aucun montant de livraison n’est ajouté.'

export class KitOrderError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'exception'
export type ExceptionReason = 'stock' | 'amount' | 'unavailable' | 'session'

export type KitMailState = {
  customerSent: boolean
  staffSent: boolean
  attempted: boolean
  configured: boolean
  customerReason?: string
  staffReason?: string
}

export type KitOrderView = {
  id: number
  firstName: string
  lastName: string
  email: string
  phone: string
  kitTitle: string
  kitSlug: string | null
  quantity: number
  amountCents: number
  paymentStatus: PaymentStatus
  exceptionReason: ExceptionReason | null
  mail: KitMailState
}

type Buyer = {
  productId: number
  quantity: number
  firstName: string
  lastName: string
  email: string
  phone: string
}

type QueryClient = {
  query: <T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: T[]; rowCount: number | null }>
  release: () => void
}

type OrderRow = {
  id: number
  product_id: number | null
  quantity: unknown
  first_name: string
  last_name: string
  email: string
  phone: string
  amount_cents: unknown
  payment_status: PaymentStatus
  exception_reason: ExceptionReason | null
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  customer_email_sent: boolean
  staff_email_sent: boolean
  emails_started_at: Date | string | null
  admin_note: string | null
}

const asInt = (value: unknown) => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return null
}

export const kitAmountCents = (priceCents: number, quantity: number) => {
  if (!Number.isSafeInteger(priceCents) || priceCents < 1) {
    throw new KitOrderError('Le prix du kit est invalide.')
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new KitOrderError('Indiquez une quantité entière, au moins 1.')
  }
  const amount = priceCents * quantity
  if (!Number.isSafeInteger(amount)) throw new KitOrderError('Le montant de la commande est trop élevé.')
  return amount
}

/** Stock après vente. Null si la baisse passerait sous zéro. */
export const stockAfterSale = (available: number, quantity: number) => {
  if (!Number.isSafeInteger(available) || available < 0) return null
  if (!Number.isSafeInteger(quantity) || quantity < 1) return null
  const next = available - quantity
  return next < 0 ? null : next
}

const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

export const parseKitBuyer = (input: {
  productId?: unknown
  quantity?: unknown
  firstName?: unknown
  lastName?: unknown
  email?: unknown
  phone?: unknown
}): Buyer => {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const productId = asInt(input.productId)
  const quantity = asInt(input.quantity)
  const firstName = text(input.firstName)
  const lastName = text(input.lastName)
  const email = text(input.email)
  const phone = text(input.phone)
  const digits = phone.replace(/\D/g, '').length
  if (productId === null || productId < 1) throw new KitOrderError('Kit introuvable.')
  if (quantity === null || quantity < 1) throw new KitOrderError('Indiquez une quantité entière, au moins 1.')
  if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
    throw new KitOrderError('Indiquez un prénom et un nom.')
  }
  if (!emailOk(email) || email.length > 200) throw new KitOrderError('Indiquez un e-mail valide.')
  if (phone.length < 8 || phone.length > 40 || digits < 8) {
    throw new KitOrderError('Indiquez un téléphone pour confirmer la remise avec l’atelier.')
  }
  return { productId, quantity, firstName, lastName, email, phone }
}

const poolOf = (payload: Payload) =>
  (
    payload.db as {
      pool: { connect: () => Promise<QueryClient>; query: QueryClient['query'] }
    }
  ).pool

const HOLD_GRACE_MS = 60_000

const holdDeadline = (fromMs = Date.now()) =>
  new Date(fromMs + CHECKOUT_HOLD_MINUTES * 60_000 + HOLD_GRACE_MS)

const heldByOthers = async (client: QueryClient, productId: number, excludeOrderId: number | null) => {
  const { rows } = await client.query<{ held: unknown }>(
    `SELECT COALESCE(SUM(quantity), 0)::int AS held
     FROM kit_stock_holds
     WHERE product_id = $1
       AND released_at IS NULL
       AND held_until > NOW()
       AND ($2::integer IS NULL OR order_id <> $2)`,
    [productId, excludeOrderId],
  )
  return asInt(rows[0]?.held)
}

const releaseKitHold = async (client: { query: QueryClient['query'] }, orderId: number) => {
  await client.query(
    `UPDATE kit_stock_holds
     SET released_at = COALESCE(released_at, NOW())
     WHERE order_id = $1 AND released_at IS NULL`,
    [orderId],
  )
}

const paymentIntentId = (checkout: Stripe.Checkout.Session) => {
  if (typeof checkout.payment_intent === 'string') return checkout.payment_intent
  return checkout.payment_intent?.id || null
}

export const kitMailSentence = (mail: KitMailState) => {
  if (mail.customerSent && mail.staffSent) {
    return 'Un e-mail récapitulatif vous a été envoyé, et le même récapitulatif a été envoyé à l’atelier.'
  }
  if (mail.customerSent) return 'Un e-mail récapitulatif vous a été envoyé. L’e-mail à l’atelier n’a pas été envoyé.'
  if (mail.staffSent) return 'L’e-mail qui vous est destiné n’a pas été envoyé. L’atelier a reçu le récapitulatif.'
  if (mail.attempted || !mail.configured) return 'Aucun e-mail n’a été envoyé.'
  return 'L’envoi d’un e-mail n’est pas confirmé.'
}

export const exceptionSentence = (reason: ExceptionReason | null) => {
  if (reason === 'stock') {
    return 'Le paiement a été reçu, mais le stock ne permettait plus cette quantité. Le stock n’a pas été diminué en dessous de zéro. La commande n’est pas acceptée.'
  }
  if (reason === 'amount') {
    return 'Le montant reçu ne correspond pas au prix du kit. La commande n’est pas acceptée et le stock n’a pas changé.'
  }
  if (reason === 'session') {
    return 'Ce paiement ne correspond pas à la session ouverte pour la commande. La commande n’est pas acceptée et le stock n’a pas changé.'
  }
  return 'Le kit n’était plus disponible au moment de la confirmation. La commande n’est pas acceptée et le stock n’a pas changé.'
}

const lockPublishedKit = async (client: QueryClient, productId: number, excludeOrderId: number | null = null) => {
  const { rows } = await client.query<{
    id: number
    title: string
    slug: string
    price_cents: unknown
    stock: unknown
    status: string | null
  }>(
    `SELECT id, title, slug, price_cents, stock::int AS stock, _status AS status
     FROM products WHERE id = $1 FOR UPDATE`,
    [productId],
  )
  const product = rows[0]
  if (!product || product.status !== 'published') return null
  const priceCents = asInt(product.price_cents)
  const catalogStock = asInt(product.stock)
  if (priceCents === null || priceCents < 1 || catalogStock === null || catalogStock < 0) return null
  const inventory = await client.query<{ stock: unknown }>(
    'SELECT stock FROM product_inventory WHERE product_id = $1 FOR UPDATE',
    [productId],
  )
  const available = inventory.rows[0] ? asInt(inventory.rows[0].stock) : catalogStock
  const held = await heldByOthers(client, productId, excludeOrderId)
  const sellable = available === null ? null : held === null ? null : sellableAfterHolds(available, held)
  if (available === null || available < 0 || sellable === null) return null
  return { id: product.id, title: product.title, slug: product.slug, priceCents, inventory: available, sellable }
}

export async function readKitForSale(payload: Payload, productId: number, quantity: number) {
  const client = await poolOf(payload).connect()
  let closed = false
  try {
    await client.query('BEGIN')
    const product = await lockPublishedKit(client, productId)
    if (!product || stockAfterSale(product.sellable, quantity) === null) {
      await client.query('ROLLBACK')
      closed = true
      if (!product) throw new KitOrderError('Ce kit n’est pas en vente.')
      throw new KitOrderError('Le stock est insuffisant pour cette quantité.', 409)
    }
    await client.query('COMMIT')
    closed = true
    return {
      id: product.id,
      title: product.title,
      slug: product.slug,
      priceCents: product.priceCents,
      stock: product.sellable,
    }
  } catch (error) {
    if (!closed) await client.query('ROLLBACK').catch(() => null)
    throw error
  } finally {
    client.release()
  }
}

const noteLine = (current: string | null, line: string) => {
  if (current?.includes(line)) return current
  return [current, line].filter(Boolean).join('\n')
}

const loadOrderRow = async (client: QueryClient, orderId: number) => {
  const { rows } = await client.query<OrderRow>(
    `SELECT id, product_id, quantity, first_name, last_name, email, phone, amount_cents,
            payment_status, exception_reason, stripe_checkout_session_id, stripe_payment_intent_id,
            customer_email_sent, staff_email_sent, emails_started_at, admin_note
     FROM orders WHERE id = $1 FOR UPDATE`,
    [orderId],
  )
  return rows[0] || null
}

const kitTitle = async (client: QueryClient, productId: number | null) => {
  if (!productId) return { title: 'Kit Mosaic Kids', slug: null as string | null }
  const { rows } = await client.query<{ title: string; slug: string }>(
    'SELECT title, slug FROM products WHERE id = $1',
    [productId],
  )
  return { title: rows[0]?.title || 'Kit Mosaic Kids', slug: rows[0]?.slug || null }
}

const viewFromRow = async (client: QueryClient, row: OrderRow): Promise<KitOrderView> => {
  const kit = await kitTitle(client, row.product_id)
  const quantity = asInt(row.quantity) || 0
  const amountCents = asInt(row.amount_cents) || 0
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    kitTitle: kit.title,
    kitSlug: kit.slug,
    quantity,
    amountCents,
    paymentStatus: row.payment_status,
    exceptionReason: row.exception_reason,
    mail: {
      customerSent: row.customer_email_sent,
      staffSent: row.staff_email_sent,
      attempted: Boolean(row.emails_started_at),
      configured: orderMailConfig() !== null,
    },
  }
}

const markException = async (
  client: QueryClient,
  row: OrderRow,
  reason: ExceptionReason,
  checkout: Stripe.Checkout.Session,
  line: string,
) => {
  const note = noteLine(row.admin_note, line)
  await client.query(
    `UPDATE orders SET
       payment_status = 'exception',
       exception_reason = $2,
       stripe_checkout_session_id = COALESCE(stripe_checkout_session_id, $3),
       stripe_payment_intent_id = COALESCE($4, stripe_payment_intent_id),
       admin_note = $5,
       updated_at = NOW()
     WHERE id = $1`,
    [row.id, reason, checkout.id, paymentIntentId(checkout), note],
  )
}

const rememberNote = async (payload: Payload, orderId: number, line: string) => {
  const { rows } = await poolOf(payload).query<{ admin_note: string | null }>(
    'SELECT admin_note FROM orders WHERE id = $1',
    [orderId],
  )
  const note = noteLine(rows[0]?.admin_note || null, line)
  await poolOf(payload).query('UPDATE orders SET admin_note = $2, updated_at = NOW() WHERE id = $1', [orderId, note])
}

const orderNoteLines = async (payload: Payload, orderId: number) => {
  const { rows } = await poolOf(payload).query<{ admin_note: string | null }>(
    'SELECT admin_note FROM orders WHERE id = $1',
    [orderId],
  )
  return (rows[0]?.admin_note || '').split('\n').map((line) => line.trim()).filter(Boolean)
}

const writeOrderNote = async (payload: Payload, orderId: number, lines: string[]) => {
  const note = lines.length ? lines.join('\n') : null
  await poolOf(payload).query('UPDATE orders SET admin_note = $2, updated_at = NOW() WHERE id = $1', [orderId, note])
}

const replaceOrderMailNote = async (payload: Payload, orderId: number, prefix: string, line: string) => {
  const kept = (await orderNoteLines(payload, orderId)).filter((row) => !row.startsWith(prefix))
  if (!kept.includes(line)) kept.push(line)
  await writeOrderNote(payload, orderId, kept)
}

const removeOrderMailNote = async (payload: Payload, orderId: number, prefix: string) => {
  const kept = (await orderNoteLines(payload, orderId)).filter((row) => !row.startsWith(prefix))
  await writeOrderNote(payload, orderId, kept)
}

const MAIL_NOT_CONFIGURED =
  'E-mail non envoyé : service non configuré (RESEND_API_KEY, expéditeur, BOOKING_NOTIFY_EMAIL).'

export const sendEmailsOnce = async (payload: Payload, view: KitOrderView): Promise<KitMailState> => {
  const configured = orderMailConfig() !== null
  if (view.paymentStatus !== 'paid') {
    return { customerSent: false, staffSent: false, attempted: false, configured }
  }
  if (view.mail.customerSent && view.mail.staffSent) {
    return { ...view.mail, configured, attempted: true }
  }
  if (!configured) {
    await rememberNote(payload, view.id, MAIL_NOT_CONFIGURED)
    return {
      customerSent: view.mail.customerSent,
      staffSent: view.mail.staffSent,
      attempted: false,
      configured: false,
      customerReason: view.mail.customerSent ? undefined : MAIL_NOT_CONFIGURED,
      staffReason: view.mail.staffSent ? undefined : MAIL_NOT_CONFIGURED,
    }
  }

  // Verrou court pendant l’appel Resend. Il est retiré si un destinataire n’a pas reçu le message.
  const claimed = await poolOf(payload).query<{ customer_email_sent: boolean; staff_email_sent: boolean }>(
    `UPDATE orders SET emails_started_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND payment_status = 'paid'
       AND (customer_email_sent IS NOT TRUE OR staff_email_sent IS NOT TRUE)
       AND (emails_started_at IS NULL OR emails_started_at < NOW() - INTERVAL '20 seconds')
     RETURNING customer_email_sent, staff_email_sent`,
    [view.id],
  )
  if (!claimed.rowCount) {
    const current = await payload.findByID({
      collection: 'orders',
      id: view.id,
      depth: 0,
      overrideAccess: true,
    })
    const customerSent = Boolean(current.customerEmailSent)
    const staffSent = Boolean(current.staffEmailSent)
    const busy = 'Un envoi est déjà en cours. Réessayez dans un instant.'
    return {
      customerSent,
      staffSent,
      attempted: customerSent && staffSent,
      configured: true,
      customerReason: customerSent ? undefined : busy,
      staffReason: staffSent ? undefined : busy,
    }
  }

  const alreadyCustomer = Boolean(claimed.rows[0]?.customer_email_sent)
  const alreadyStaff = Boolean(claimed.rows[0]?.staff_email_sent)
  let customerSent = alreadyCustomer
  let staffSent = alreadyStaff
  let customerReason: string | undefined
  let staffReason: string | undefined
  try {
    const courrier = await customerCourriers(payload)
    const result = await sendKitOrderEmails(
      {
        toCustomer: view.email,
        firstName: view.firstName,
        lastName: view.lastName,
        kitTitle: view.kitTitle,
        quantity: view.quantity,
        paidCents: view.amountCents,
      },
      { customer: !alreadyCustomer, staff: !alreadyStaff },
      {
        subject: courrier.kitSubject,
        text: fillMail(courrier.kitBody, {
          prenom: view.firstName,
          nom: view.lastName,
          kit: view.kitTitle,
          quantite: String(view.quantity),
          paye: formatMoney(view.amountCents),
        }),
      },
    )
    customerSent = alreadyCustomer || result.customer.sent
    staffSent = alreadyStaff || result.staff.sent
    if (!alreadyCustomer && !result.customer.sent) {
      customerReason = result.customer.reason
      await replaceOrderMailNote(
        payload,
        view.id,
        'E-mail client non envoyé',
        `E-mail client non envoyé : ${result.customer.reason ?? 'raison inconnue.'}`,
      )
    } else if (!alreadyCustomer && result.customer.sent) {
      await removeOrderMailNote(payload, view.id, 'E-mail client non envoyé')
    }
    if (!alreadyStaff && !result.staff.sent) {
      staffReason = result.staff.reason
      await replaceOrderMailNote(
        payload,
        view.id,
        'E-mail atelier non envoyé',
        `E-mail atelier non envoyé : ${result.staff.reason ?? 'raison inconnue.'}`,
      )
    } else if (!alreadyStaff && result.staff.sent) {
      await removeOrderMailNote(payload, view.id, 'E-mail atelier non envoyé')
    }
  } finally {
    await poolOf(payload).query(
      `UPDATE orders SET customer_email_sent = $2, staff_email_sent = $3,
         emails_started_at = CASE WHEN $4 THEN COALESCE(emails_started_at, NOW()) ELSE NULL END,
         updated_at = NOW()
       WHERE id = $1`,
      [view.id, customerSent, staffSent, customerSent && staffSent],
    )
  }
  return {
    customerSent,
    staffSent,
    attempted: customerSent && staffSent,
    configured: true,
    customerReason,
    staffReason,
  }
}

export async function applyPaidKitCheckout(payload: Payload, checkout: Stripe.Checkout.Session): Promise<KitOrderView | null> {
  if (checkout.metadata?.kind !== KIT_KIND) return null
  const orderId = asInt(checkout.metadata.orderId)
  if (orderId === null) throw new KitOrderError('Commande introuvable.')

  const client = await poolOf(payload).connect()
  let view: KitOrderView
  try {
    await client.query('BEGIN')
    const row = await loadOrderRow(client, orderId)
    if (!row) {
      await client.query('ROLLBACK')
      throw new KitOrderError('Commande introuvable.')
    }
    if (row.payment_status === 'paid' || row.payment_status === 'exception') {
      await releaseKitHold(client, row.id)
      view = await viewFromRow(client, row)
      await client.query('COMMIT')
    } else {
      const intent = paymentIntentId(checkout)
      const storedSession = row.stripe_checkout_session_id
      const amount = asInt(row.amount_cents)
      const quantity = asInt(row.quantity)
      const metaQuantity = checkout.metadata.quantity ? asInt(checkout.metadata.quantity) : quantity
      const sameSession = !storedSession || storedSession === checkout.id
      const amountOk =
        checkout.payment_status === 'paid' &&
        checkout.currency === 'eur' &&
        typeof checkout.amount_total === 'number' &&
        amount !== null &&
        checkout.amount_total === amount &&
        quantity !== null &&
        metaQuantity === quantity

      if (!sameSession) {
        await markException(client, row, 'session', checkout, 'Session Stripe différente. Stock inchangé.')
        await releaseKitHold(client, row.id)
      } else if (!amountOk || quantity === null) {
        await markException(
          client,
          row,
          'amount',
          checkout,
          `Montant reçu ${formatEuros(typeof checkout.amount_total === 'number' ? checkout.amount_total : 0)} différent du prix du kit. Stock inchangé.`,
        )
        await releaseKitHold(client, row.id)
      } else if (!row.product_id) {
        await markException(client, row, 'unavailable', checkout, 'Kit introuvable au moment du paiement. Stock inchangé.')
        await releaseKitHold(client, row.id)
      } else {
        const product = await lockPublishedKit(client, row.product_id, row.id)
        const nextInventory = product ? stockAfterSale(product.inventory, quantity) : null
        const reserved = product ? stockAfterSale(product.sellable, quantity) : null
        if (!product) {
          await markException(client, row, 'unavailable', checkout, 'Kit plus en vente au moment du paiement. Stock inchangé.')
          await releaseKitHold(client, row.id)
        } else if (reserved === null || nextInventory === null) {
          await markException(
            client,
            row,
            'stock',
            checkout,
            'Paiement reçu, stock insuffisant. Aucune quantité retirée, stock non négatif.',
          )
          await releaseKitHold(client, row.id)
        } else {
          // Baisse du stock inventaire, pas du stock affichable : les autres retenues restent comptées à part.
          await client.query(
            `INSERT INTO product_inventory (product_id, stock) VALUES ($1, $2)
             ON CONFLICT (product_id) DO UPDATE SET stock = EXCLUDED.stock`,
            [product.id, nextInventory],
          )
          await client.query(
            `UPDATE orders SET
               payment_status = 'paid',
               exception_reason = NULL,
               stripe_checkout_session_id = $2,
               stripe_payment_intent_id = $3,
               paid_at = COALESCE(paid_at, NOW()),
               updated_at = NOW()
             WHERE id = $1`,
            [row.id, checkout.id, intent],
          )
          await releaseKitHold(client, row.id)
        }
      }
      const fresh = await loadOrderRow(client, orderId)
      if (!fresh) {
        await client.query('ROLLBACK')
        throw new KitOrderError('Commande introuvable.')
      }
      view = await viewFromRow(client, fresh)
      await client.query('COMMIT')
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => null)
    throw error
  } finally {
    client.release()
  }

  if (view.paymentStatus === 'paid') view.mail = await sendEmailsOnce(payload, view)
  return view
}

export async function closeUnpaidKitCheckout(payload: Payload, checkout: Stripe.Checkout.Session) {
  if (checkout.metadata?.kind !== KIT_KIND) return null
  if (checkout.payment_status === 'paid') return applyPaidKitCheckout(payload, checkout)
  const orderId = asInt(checkout.metadata.orderId)
  if (orderId === null) return null
  const current = await payload.findByID({
    collection: 'orders',
    id: orderId,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)
  if (!current || current.paymentStatus !== 'pending') {
    if (current) await releaseKitHold(poolOf(payload), orderId)
    return current
  }
  if (checkout.status !== 'expired' && checkout.payment_status !== 'unpaid') return current
  const updated = await payload.update({
    collection: 'orders',
    id: orderId,
    overrideAccess: true,
    context: { kitOrderWrite: true },
    data: {
      paymentStatus: 'failed',
      adminNote: 'Paiement non abouti. Stock inchangé.',
    },
  })
  await releaseKitHold(poolOf(payload), orderId)
  return updated
}

export async function holdKitForCheckout(payload: Payload, input: Parameters<typeof parseKitBuyer>[0]) {
  const buyer = parseKitBuyer(input)
  const client = await poolOf(payload).connect()
  let closed = false
  try {
    await client.query('BEGIN')
    const product = await lockPublishedKit(client, buyer.productId)
    if (!product || stockAfterSale(product.sellable, buyer.quantity) === null) {
      await client.query('ROLLBACK')
      closed = true
      if (!product) throw new KitOrderError('Ce kit n’est pas en vente.')
      throw new KitOrderError('Le stock est insuffisant pour cette quantité.', 409)
    }
    const amountCents = kitAmountCents(product.priceCents, buyer.quantity)
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO orders (
         product_id, quantity, first_name, last_name, email, phone, amount_cents,
         payment_status, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', NOW(), NOW())
       RETURNING id`,
      [product.id, buyer.quantity, buyer.firstName, buyer.lastName, buyer.email, buyer.phone, amountCents],
    )
    const orderId = asInt(inserted.rows[0]?.id)
    if (orderId === null) throw new KitOrderError('La commande n’a pas pu être ouverte.', 500)
    await client.query(
      `INSERT INTO kit_stock_holds (order_id, product_id, quantity, held_until)
       VALUES ($1, $2, $3, $4)`,
      [orderId, product.id, buyer.quantity, holdDeadline()],
    )
    await client.query('COMMIT')
    closed = true
    return {
      orderId,
      amountCents,
      quantity: buyer.quantity,
      email: buyer.email,
      product: { id: product.id, title: product.title, priceCents: product.priceCents },
    }
  } catch (error) {
    if (!closed) await client.query('ROLLBACK').catch(() => null)
    throw error
  } finally {
    client.release()
  }
}

export async function startKitCheckout(payload: Payload, input: Parameters<typeof parseKitBuyer>[0]) {
  const held = await holdKitForCheckout(payload, input)

  try {
    const expiresAt = Math.floor(Date.now() / 1000) + CHECKOUT_HOLD_MINUTES * 60
    const checkout = await getStripe().checkout.sessions.create(
      {
        mode: 'payment',
        expires_at: expiresAt,
        success_url: `${siteUrl()}/boutique/retour/?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl()}/boutique/annulation/?order=${held.orderId}`,
        customer_email: held.email,
        client_reference_id: String(held.orderId),
        payment_method_types: ['card'],
        line_items: [
          {
            quantity: held.quantity,
            price_data: {
              currency: 'eur',
              unit_amount: held.product.priceCents,
              product_data: {
                name: held.product.title,
                description: `Paiement intégral. ${KIT_HANDOVER}`,
              },
            },
          },
        ],
        metadata: {
          kind: KIT_KIND,
          orderId: String(held.orderId),
          productId: String(held.product.id),
          quantity: String(held.quantity),
          amountCents: String(held.amountCents),
        },
        payment_intent_data: {
          metadata: {
            kind: KIT_KIND,
            orderId: String(held.orderId),
            productId: String(held.product.id),
          },
        },
      },
      { idempotencyKey: `unica-kit-${held.orderId}` },
    )
    if (!checkout.url) throw new KitOrderError('Stripe n’a pas renvoyé d’URL de paiement.', 502)
    await payload.update({
      collection: 'orders',
      id: held.orderId,
      overrideAccess: true,
      context: { kitOrderWrite: true },
      data: { stripeCheckoutSessionId: checkout.id },
    })
    if (typeof checkout.expires_at === 'number') {
      await poolOf(payload).query(
        `UPDATE kit_stock_holds
         SET held_until = $2
         WHERE order_id = $1 AND released_at IS NULL`,
        [held.orderId, new Date(checkout.expires_at * 1000 + HOLD_GRACE_MS)],
      ).catch(() => null)
    }
    return { url: checkout.url, orderId: held.orderId, amountCents: held.amountCents }
  } catch (error) {
    await payload.update({
      collection: 'orders',
      id: held.orderId,
      overrideAccess: true,
      context: { kitOrderWrite: true },
      data: {
        paymentStatus: 'failed',
        adminNote: 'Paiement non ouvert : la session Stripe n’a pas été créée. Stock inchangé.',
      },
    }).catch(() => null)
    await releaseKitHold(poolOf(payload), held.orderId).catch(() => null)
    throw error
  }
}

export async function abandonKitCheckout(payload: Payload, orderId: number) {
  const order = await payload.findByID({
    collection: 'orders',
    id: orderId,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)
  if (!order) return 'missing' as const
  if (order.paymentStatus === 'paid') {
    await releaseKitHold(poolOf(payload), order.id)
    return 'paid' as const
  }
  if (order.paymentStatus === 'exception') {
    await releaseKitHold(poolOf(payload), order.id)
    return 'exception' as const
  }
  if (order.paymentStatus === 'failed') {
    await releaseKitHold(poolOf(payload), order.id)
    return 'failed' as const
  }
  if (!order.stripeCheckoutSessionId) {
    await payload.update({
      collection: 'orders',
      id: order.id,
      overrideAccess: true,
      context: { kitOrderWrite: true },
      data: { paymentStatus: 'failed', adminNote: 'Paiement quitté avant Stripe. Stock inchangé.' },
    })
    await releaseKitHold(poolOf(payload), order.id)
    return 'failed' as const
  }

  const stripe = getStripe()
  const checkout = await stripe.checkout.sessions.retrieve(order.stripeCheckoutSessionId)
  if (checkout.payment_status === 'paid') {
    await applyPaidKitCheckout(payload, checkout)
    return 'paid' as const
  }
  if (checkout.status === 'open') {
    await stripe.checkout.sessions.expire(order.stripeCheckoutSessionId).catch(() => null)
  }
  await payload.update({
    collection: 'orders',
    id: order.id,
    overrideAccess: true,
    context: { kitOrderWrite: true },
    data: { paymentStatus: 'failed', adminNote: 'Paiement non terminé. Stock inchangé.' },
  })
  await releaseKitHold(poolOf(payload), order.id)
  return 'failed' as const
}

const markProductEvent = async (payload: Payload, eventId: string, type: string) => {
  const result = await poolOf(payload).query(
    `INSERT INTO product_webhook_events (event_id, event_type, processed_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (event_id) DO NOTHING
     RETURNING event_id`,
    [eventId, type],
  )
  return Boolean(result.rowCount)
}

const productEventSeen = async (payload: Payload, eventId: string) => {
  const result = await poolOf(payload).query(
    'SELECT event_id FROM product_webhook_events WHERE event_id = $1',
    [eventId],
  )
  return result.rows.length > 0
}

export async function presentKitOrder(payload: Payload, orderId: number): Promise<KitOrderView | null> {
  const order = await payload.findByID({
    collection: 'orders',
    id: orderId,
    depth: 1,
    overrideAccess: true,
  }).catch(() => null)
  if (!order) return null
  const product = order.product && typeof order.product === 'object' ? order.product : null
  return {
    id: order.id,
    firstName: order.firstName,
    lastName: order.lastName,
    email: order.email,
    phone: order.phone,
    kitTitle: product?.title || 'Kit Mosaic Kids',
    kitSlug: product?.slug || null,
    quantity: order.quantity,
    amountCents: order.amountCents,
    paymentStatus: order.paymentStatus,
    exceptionReason: order.exceptionReason || null,
    mail: {
      customerSent: Boolean(order.customerEmailSent),
      staffSent: Boolean(order.staffEmailSent),
      attempted: Boolean(order.emailsStartedAt),
      configured: orderMailConfig() !== null,
    },
  }
}

const kitMailStillMissing = (result: unknown) => {
  if (!result || typeof result !== 'object' || !('mail' in result)) return false
  const view = result as KitOrderView
  return view.paymentStatus === 'paid' && view.mail.configured && (!view.mail.customerSent || !view.mail.staffSent)
}

export async function processProductStripeEvent(payload: Payload, event: Stripe.Event) {
  if (await productEventSeen(payload, event.id)) return { duplicate: true as const }
  const session = event.data.object as Stripe.Checkout.Session
  const kitEvent = session.metadata?.kind === KIT_KIND
  if (!kitEvent && event.type.startsWith('checkout.session.')) {
    await markProductEvent(payload, event.id, event.type)
    return { ignored: true as const, type: event.type }
  }
  let result: unknown
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      if (session.payment_status === 'paid') result = await applyPaidKitCheckout(payload, session)
      else result = { pending: true as const }
      break
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed':
      result = await closeUnpaidKitCheckout(payload, session)
      break
    default:
      result = { ignored: true as const, type: event.type }
  }
  if (kitMailStillMissing(result)) {
    return { ...(result as KitOrderView), emailStillMissing: true as const }
  }
  await markProductEvent(payload, event.id, event.type)
  return result
}
