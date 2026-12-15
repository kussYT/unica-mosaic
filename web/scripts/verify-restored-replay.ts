/**
 * Rejoue les événements Checkout connus sur une base locale restaurée.
 * Refuse toute autre base. N’appelle ni Stripe ni Resend.
 */
import { getPayload } from 'payload'

import config from '@payload-config'
import { processProductStripeEvent } from '../src/lib/kit-order.ts'
import { processStripeEvent } from '../src/lib/stripe-fulfillment.ts'

const databaseUrl = process.env.DATABASE_URL || ''
let parsed: URL
try {
  parsed = new URL(databaseUrl)
} catch {
  console.error('DATABASE_URL illisible')
  process.exit(2)
}
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '5434' || parsed.pathname !== '/unica_mosaic_restore') {
  console.error('Refus : cette vérification ne vise que unica_mosaic_restore sur 127.0.0.1:5434.')
  process.exit(2)
}

delete process.env.RESERVATION_REVIEW_NOTIFY
delete process.env.STRIPE_SECRET_KEY
delete process.env.STRIPE_WEBHOOK_SECRET
delete process.env.STRIPE_PRODUCT_WEBHOOK_SECRET
process.env.RESEND_API_KEY = 're_test_local'
process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
process.env.BOOKING_NOTIFY_EMAIL = 'marie@example.com'

type Call = { host: string; subject: string }
const calls: Call[] = []
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input), 'http://local.invalid')
  let subject = ''
  try {
    const body = JSON.parse(String(init?.body || '{}')) as { subject?: string }
    subject = body.subject || ''
  } catch {
    subject = 'illisible'
  }
  calls.push({ host: url.host, subject })
  return new Response('{}', { status: 200 })
}

const completed = (
  eventId: string,
  sessionId: string,
  reservationId: string,
  amount: number,
  paymentIntent: string,
) => ({
  id: eventId,
  object: 'event',
  type: 'checkout.session.completed',
  data: {
    object: {
      id: sessionId,
      object: 'checkout.session',
      amount_total: amount,
      currency: 'eur',
      payment_status: 'paid',
      status: 'complete',
      payment_intent: paymentIntent,
      metadata: { reservationId },
    },
  },
})

const expired = (eventId: string, sessionId: string, reservationId: string) => ({
  id: eventId,
  object: 'event',
  type: 'checkout.session.expired',
  data: {
    object: {
      id: sessionId,
      object: 'checkout.session',
      amount_total: 6000,
      currency: 'eur',
      payment_status: 'unpaid',
      status: 'expired',
      metadata: { reservationId },
    },
  },
})

const events = [
  completed('evt_1Uki8yKReb5uY4GD7Yx4id7E', 'cs_live_agvxh8wnRr5gP0yhZaOkCRqh7gBc3e9ToGpkCawxPebEa6xLKGfZHvbPJC', '20', 4000, 'pi_3Uki8LKReb5uY4GD0ItfwqAQ'),
  completed('evt_1UlmdXKReb5uY4GDG47lkcJs', 'cs_live_agLkejX0GZ0DIrbkPrZHbiwTa6JWBOKPCO3Fvd00XhVbxDZIpbWlft7Mug', '23', 6000, 'pi_3UlmdUKReb5uY4GD1jpEAQiu'),
  completed('evt_1UlqPZKReb5uY4GD7EBVrD9V', 'cs_live_agPC4zEO0dJaY0EIRxQYkSfGTDw7Cgypu0ThpJEdMZGoI41jVz0FQbaw6Q', '24', 6000, 'pi_3UlqPWKReb5uY4GD10hBt7sR'),
  completed('evt_1UlrMSKReb5uY4GDVKALTbq1', 'cs_live_agZY7rRFSH0tnS7hdGOFGY0O2A0ucaDDA07mJPrTK54XQnbKKShhEw2A2H', '25', 6000, 'pi_3UlrMPKReb5uY4GD1b3O6P6p'),
  completed('evt_1UlsvmKReb5uY4GDsPBOZhkB', 'cs_live_agDEoosogNSTKEnUT0hTeV56xpAPg80lx9sXBlelsCTKSIwfqwQRAXqrgG', '26', 7000, 'pi_3UlsvjKReb5uY4GD1KhT7DRS'),
  completed('evt_1UmZS4KReb5uY4GDjGwBdTwk', 'cs_live_ageA3sXPLx8reS6sGRDV9zKLWb2XLf2CDxzUan5iR9dmbYxL99eN5Oe5R2', '28', 6000, 'pi_3UmZS3KReb5uY4GD13vF5LjE'),
  completed('evt_1Umx5FKReb5uY4GDFLRP6nUx', 'cs_live_agq5V22yf0ve3up6uMYdCIC13Of1Ak0B6LvpQfuonzVNWk9sKREOl5MzY3', '32', 6000, 'pi_3Umx4kKReb5uY4GD033hm74V'),
  expired('evt_1Um9KEKReb5uY4GDAQn3bRGp', 'cs_live_agcpFFay81tVZlD9taRwzRqU6Z90YMpNog40e7sdoy9ZRxMJiExm180jWQ', '27'),
  expired('evt_1UmvwHKReb5uY4GDRABuoRVg', 'cs_live_agJbsIQTC09YhxaJ0z1BhTrxNgEnG2FH1mWsO3mMNLUDZ2qgxxfpjSFL7K', '30'),
]

const payload = await getPayload({ config })
const pool = payload.db.pool

const before = await pool.query(
  `SELECT id, status::text AS status, payment_status::text AS payment_status,
          paid_cents::text AS paid_cents, total_cents::text AS total_cents,
          customer_email_sent, staff_email_sent, stripe_payment_intent_id
   FROM reservations WHERE id = ANY($1::int[]) ORDER BY id`,
  [[20, 23, 24, 25, 26, 27, 28, 30, 32]],
)
const sessionsBefore = await pool.query(
  `SELECT id, state::text AS state, manual_full,
          (SELECT version_state::text FROM _sessions_v v WHERE v.parent_id = sessions.id AND v.latest LIMIT 1) AS version_state
   FROM sessions WHERE id = ANY($1::int[]) ORDER BY id`,
  [[19, 23, 25, 26, 35]],
)

for (const event of events) {
  const workshop = await processStripeEvent(payload, event as never) as {
    duplicate?: boolean
    alreadyReflected?: boolean
    alreadyConfirmed?: boolean
    exception?: boolean
    unchanged?: boolean
    emailStillMissing?: boolean
  }
  const kit = await processProductStripeEvent(payload, event as never) as {
    ignored?: boolean
    duplicate?: boolean
    emailStillMissing?: boolean
  }
  console.log(JSON.stringify({
    event: event.id,
    reservation: (event.data.object.metadata as { reservationId: string }).reservationId,
    workshop: workshop.duplicate ? 'duplicate' : workshop.unchanged ? 'unchanged' : workshop.emailStillMissing ? 'mail-missing' : 'reflected',
    confirmed: workshop.alreadyConfirmed === true,
    exception: workshop.exception === true,
    kit: kit.ignored ? 'ignored' : kit.duplicate ? 'duplicate' : kit.emailStillMissing ? 'mail-missing' : 'other',
    resend: calls.filter((call) => call.host === 'api.resend.com').length,
  }))
}

const second = await processStripeEvent(payload, events[4] as never)
const secondKit = await processProductStripeEvent(payload, events[4] as never)
console.log(JSON.stringify({
  secondWorkshop: second,
  secondKit,
  mailsAfterSecond: calls.length,
}))

const after = await pool.query(
  `SELECT id, status::text AS status, payment_status::text AS payment_status,
          paid_cents::text AS paid_cents, total_cents::text AS total_cents,
          customer_email_sent, staff_email_sent, stripe_payment_intent_id
   FROM reservations WHERE id = ANY($1::int[]) ORDER BY id`,
  [[20, 23, 24, 25, 26, 27, 28, 30, 32]],
)
const sessionsAfter = await pool.query(
  `SELECT id, state::text AS state, manual_full,
          (SELECT version_state::text FROM _sessions_v v WHERE v.parent_id = sessions.id AND v.latest LIMIT 1) AS version_state
   FROM sessions WHERE id = ANY($1::int[]) ORDER BY id`,
  [[19, 23, 25, 26, 35]],
)
const orders = await pool.query('SELECT count(*)::int AS n FROM orders')
console.log('BEFORE', JSON.stringify(before.rows))
console.log('AFTER', JSON.stringify(after.rows))
console.log('SESSIONS_BEFORE', JSON.stringify(sessionsBefore.rows))
console.log('SESSIONS_AFTER', JSON.stringify(sessionsAfter.rows))
console.log('ORDERS', orders.rows[0]?.n)
const resendCalls = calls.filter((call) => call.host === 'api.resend.com')
console.log('MAILS', JSON.stringify(resendCalls.map((call) => call.subject)))

const row26 = after.rows.find((row: { id: number }) => row.id === 26)
const unchangedExcept20 = after.rows.every((row: {
  id: number
  status: string
  payment_status: string
  paid_cents: string
  total_cents: string
  stripe_payment_intent_id: string | null
}, index: number) => {
  const previous = before.rows[index]
  if (row.id === 20) {
    return row.status === 'confirmed' && row.payment_status === 'paid' && row.paid_cents === previous.paid_cents
  }
  return row.status === previous.status
    && row.payment_status === previous.payment_status
    && row.paid_cents === previous.paid_cents
    && row.total_cents === previous.total_cents
    && row.customer_email_sent === previous.customer_email_sent
    && row.staff_email_sent === previous.staff_email_sent
    && row.stripe_payment_intent_id === previous.stripe_payment_intent_id
})
const sessionsLocked = sessionsAfter.rows.every((row: { state: string; manual_full: boolean; version_state: string }) =>
  row.state === 'full' && row.manual_full === true && row.version_state === 'full',
)
if (!row26 || row26.status !== 'held' || row26.payment_status !== 'exception' || row26.paid_cents !== '0') {
  console.error('La 26 a bougé')
  process.exit(1)
}
if (!unchangedExcept20) {
  console.error('Une réservation autre que le courrier de la 20 a changé')
  process.exit(1)
}
if (!sessionsLocked) {
  console.error('Une des cinq séances n’est plus fermée à la main')
  process.exit(1)
}
if (Number(orders.rows[0]?.n) !== 0) {
  console.error('Une commande de kit a été créée')
  process.exit(1)
}
const mailSubjects = resendCalls.map((call) => call.subject)
if (resendCalls.length !== 2 || mailSubjects.some((subject) => subject.toLowerCase().includes('kit'))) {
  console.error('Les e-mails simulés ne sont pas exactement les deux courriers manquants de la 20')
  process.exit(1)
}
if (!(second as { duplicate?: boolean }).duplicate || !(secondKit as { duplicate?: boolean }).duplicate) {
  console.error('Le second passage n’est pas ignoré')
  process.exit(1)
}
console.log('REPLAY_OK')
process.exit(0)
