import type { Payload } from 'payload'
import type Stripe from 'stripe'

import { settlementForStripeAmount } from '@/lib/booking'
import {
  combineRecipient,
  confirmationStamp,
  describeResend,
  failureLine,
  knownReservationRecipients,
  noteWithoutPrefix,
  type EmailActionResult,
} from '@/lib/email-delivery'
import { getArrivalCopy } from '@/lib/arrival'
import { formatMoney, sendBookingEmails } from '@/lib/mail'
import { customerCourriers, fillMail } from '@/lib/mail-template'
import { notifyPurchasedGiftCard } from '@/lib/gift-card-delivery'
import { cancelGiftCardCheckout, fulfillGiftCardCheckout, isGiftCardCheckoutSession } from '@/lib/gift-cards'
import { maybeNotifyPaymentReview } from '@/lib/payment-review'
import { getStripe, siteUrl, stripeConfigured } from '@/lib/stripe'

/** Jour, date et horaires en heure française, jamais en UTC brut. */
export const formatReservationWhen = (startsAt: string, endsAt: string) => {
  const start = new Date(startsAt)
  const end = new Date(endsAt)
  const day = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(start)
  const clock = { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  const time = new Intl.DateTimeFormat('fr-FR', clock).format(start)
  const endTime = new Intl.DateTimeFormat('fr-FR', clock).format(end)
  return `${day}, ${time} – ${endTime}`
}

type PgClient = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>
  release: () => void
}

type PgPool = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>
  connect?: () => Promise<PgClient>
}

const poolOf = (payload: Payload): PgPool | null => {
  const pool = (payload.db as { pool?: PgPool }).pool
  return pool?.query ? pool : null
}

const reviewMarker = (checkoutId: string) => `Paiement à vérifier (${checkoutId})`

/** Réserve l’événement. Un échec laisse succeeded_at vide pour qu’un retry aboutisse. */
export async function claimStripeEvent(
  payload: Payload,
  eventId: string,
  type: string,
): Promise<'fresh' | 'retry' | 'done'> {
  const pool = poolOf(payload)
  if (!pool) return 'fresh'
  const inserted = await pool.query(
    `INSERT INTO stripe_webhook_events (event_id, event_type, processed_at, succeeded_at)
     VALUES ($1, $2, NOW(), NULL)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING event_id`,
    [eventId, type],
  )
  if (inserted.rowCount) return 'fresh'
  const existing = await pool.query(
    `SELECT succeeded_at FROM stripe_webhook_events WHERE event_id = $1`,
    [eventId],
  )
  return existing.rows[0]?.succeeded_at ? 'done' : 'retry'
}

export async function completeStripeEvent(payload: Payload, eventId: string) {
  const pool = poolOf(payload)
  if (!pool) return
  await pool.query(
    `UPDATE stripe_webhook_events
     SET succeeded_at = NOW()
     WHERE event_id = $1 AND succeeded_at IS NULL`,
    [eventId],
  )
}

export async function markStripeEventProcessed(payload: Payload, eventId: string, type: string) {
  const claim = await claimStripeEvent(payload, eventId, type)
  return claim !== 'done'
}

async function withEventLock<T>(payload: Payload, eventId: string, run: () => Promise<T>): Promise<T> {
  const pool = poolOf(payload)
  if (!pool?.connect) return run()
  const client = await pool.connect()
  try {
    await client.query(`SELECT pg_advisory_lock(hashtext($1), 42015)`, [eventId])
    return await run()
  } finally {
    await client.query(`SELECT pg_advisory_unlock(hashtext($1), 42015)`, [eventId]).catch(() => undefined)
    client.release()
  }
}

export async function findReservationByCheckout(
  payload: Payload,
  checkoutSession: Stripe.Checkout.Session,
) {
  const byMeta = checkoutSession.metadata?.reservationId
  if (byMeta) {
    const doc = await payload.findByID({
      collection: 'reservations',
      id: byMeta,
      depth: 1,
      overrideAccess: true,
    }).catch(() => null)
    if (doc) return doc
  }
  const found = await payload.find({
    collection: 'reservations',
    depth: 1,
    limit: 1,
    overrideAccess: true,
    where: { stripeCheckoutSessionId: { equals: checkoutSession.id } },
  })
  return found.docs[0] || null
}

const RESERVATION_NOT_READY = 'Le renvoi concerne une réservation confirmée. Aucun e-mail n’est parti.'

async function retryPaidReservationEmails(payload: Payload, id: number | string) {
  try {
    await resendReservationEmails(payload, id)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'erreur inconnue'
    console.error(`E-mail de réservation non abouti (${message}).`)
  }
}

export async function resendReservationEmails(
  payload: Payload,
  id: number | string,
  options?: { forceCustomer?: boolean },
): Promise<EmailActionResult> {
  const reservation = await payload
    .findByID({
      collection: 'reservations',
      id,
      depth: 1,
      overrideAccess: true,
    })
    .catch(() => null)
  if (!reservation) {
    return { status: 404, body: { message: 'Réservation introuvable.', customerSent: false, staffSent: false } }
  }
  const onSiteDue = reservation.payOnSite === true && reservation.paymentStatus !== 'paid'
  const manualOpen = reservation.origin === 'manual' && reservation.paymentStatus !== 'paid'
  const balanceDue = (reservation.balanceCents ?? 0) > 0
  const confirmationTone = manualOpen ? (balanceDue ? 'workshop' : 'reserved') : undefined
  if (reservation.status !== 'confirmed' || (reservation.paymentStatus !== 'paid' && !onSiteDue && !manualOpen)) {
    return { status: 409, body: { message: RESERVATION_NOT_READY, customerSent: false, staffSent: false } }
  }

  const known = knownReservationRecipients(reservation)
  const forceCustomer = options?.forceCustomer === true
  const now = new Date().toISOString()
  if (forceCustomer && !reservation.email?.trim()) {
    return {
      status: 409,
      body: {
        message: 'Ajoutez d’abord l’adresse e-mail du client, puis renvoyez la confirmation.',
        customerSent: false,
        staffSent: known.staffSent,
      },
    }
  }
  if (known.customerSent && known.staffSent && !forceCustomer) {
    if (!reservation.customerEmailSent || !reservation.staffEmailSent || !reservation.confirmationEmailSentAt) {
      await payload.update({
        collection: 'reservations',
        id: reservation.id,
        overrideAccess: true,
        context: { skipCapacityGuard: true },
        data: {
          customerEmailSent: true,
          staffEmailSent: true,
          confirmationEmailSentAt: reservation.confirmationEmailSentAt || now,
        },
      })
    }
    return {
      status: 200,
      body: {
        message: describeResend({
          eligible: true,
          ineligibleMessage: RESERVATION_NOT_READY,
          beforeCustomer: true,
          beforeStaff: true,
          afterCustomer: true,
          afterStaff: true,
          customerSuccess: 'E-mail client envoyé.',
          staffSuccess: 'Notification Marie envoyée.',
          customerFailure: failureLine('E-mail client non envoyé'),
          staffFailure: failureLine('Notification Marie non envoyée'),
        }),
        customerSent: true,
        staffSent: true,
      },
    }
  }

  const session = typeof reservation.session === 'object' && reservation.session ? reservation.session : null
  const workshop = session && typeof session.workshop === 'object' && session.workshop ? session.workshop : null
  const booking = {
    toCustomer: reservation.email || '',
    firstName: reservation.firstName,
    lastName: reservation.lastName || '',
    workshopTitle: workshop?.title || 'Atelier UNICA',
    whenLabel:
      session?.startsAt && session?.endsAt
        ? formatReservationWhen(String(session.startsAt), String(session.endsAt))
        : 'Date à confirmer',
    participants: reservation.participants,
    childFirstNames: reservation.childFirstNames || null,
    paidCents: reservation.paidCents ?? 0,
    balanceCents: reservation.balanceCents ?? 0,
    giftCents: (reservation as { giftCents?: number | null }).giftCents ?? 0,
    giftCardCents: typeof (reservation as unknown as { giftCardCents?: unknown }).giftCardCents === 'number'
      ? (reservation as unknown as { giftCardCents: number }).giftCardCents
      : undefined,
    practicalInfo: workshop?.practicalInfo || session?.place || null,
  }
  const courrier = await customerCourriers(payload)
  const arrival = await getArrivalCopy(payload)
  const mail = await sendBookingEmails(
    {
      ...booking,
      startsAt: session?.startsAt ? String(session.startsAt) : null,
      arrivalLeadMinutes: arrival.leadMinutes,
      arrivalNotice: (workshop && 'emailNotice' in workshop && typeof workshop.emailNotice === 'string' && workshop.emailNotice.trim()) || arrival.notice,
      totalCents: reservation.totalCents ?? (reservation.paidCents ?? 0) + (reservation.balanceCents ?? 0),
      place: session?.place || null,
      phone: reservation.phone || null,
      reservationId: reservation.id,
      paymentStatus: reservation.paymentStatus,
      awaitingOnSitePayment: onSiteDue,
      confirmationTone,
      adminUrl: `${siteUrl()}/admin/collections/reservations/${reservation.id}`,
      practicalInfo: workshop?.practicalInfo || null,
      tone: typeof workshop?.tone === 'string' ? workshop.tone : null,
    },
    { customer: forceCustomer || !known.customerSent, staff: !known.staffSent },
    onSiteDue || manualOpen ? undefined : {
      subject: courrier.reservationSubject,
      text: fillMail(courrier.reservationBody, {
        prenom: booking.firstName,
        nom: booking.lastName,
        atelier: booking.workshopTitle,
        date: booking.whenLabel,
        participants: String(booking.participants),
        paye: formatMoney(booking.paidCents),
        solde: formatMoney(booking.balanceCents),
        pratiques: booking.practicalInfo || '',
      }),
    },
  )
  const customerSent = combineRecipient(known.customerSent, mail.customer)
  const staffSent = combineRecipient(known.staffSent, mail.staff)
  const customerFailure = failureLine('E-mail client non envoyé', mail.customer.reason)
  const staffFailure = failureLine('Notification Marie non envoyée', mail.staff.reason)
  const customerResend = forceCustomer && known.customerSent
  const message = describeResend({
    eligible: true,
    ineligibleMessage: RESERVATION_NOT_READY,
    beforeCustomer: customerResend ? false : known.customerSent,
    beforeStaff: known.staffSent,
    afterCustomer: customerResend ? mail.customer.sent === true : customerSent,
    afterStaff: staffSent,
    customerSuccess: customerResend ? 'E-mail client renvoyé.' : 'E-mail client envoyé.',
    staffSuccess: 'Notification Marie envoyée.',
    customerFailure,
    staffFailure,
  })
  const prefixes: string[] = []
  const additions: string[] = []
  if (forceCustomer || !known.customerSent) {
    prefixes.push('E-mail client ')
    additions.push(
      customerSent
        ? forceCustomer && known.customerSent
          ? 'E-mail client renvoyé.'
          : 'E-mail client envoyé.'
        : customerFailure,
    )
  }
  if (!known.staffSent) {
    prefixes.push('Notification Marie ')
    additions.push(staffSent ? 'Notification Marie envoyée.' : staffFailure)
  }
  await payload.update({
    collection: 'reservations',
    id: reservation.id,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: {
      customerEmailSent: customerSent,
      staffEmailSent: staffSent,
      confirmationEmailSentAt: confirmationStamp(
        customerSent && staffSent,
        known.customerSent && known.staffSent ? reservation.confirmationEmailSentAt : null,
        now,
      ),
      adminNote: noteWithoutPrefix(reservation.adminNote, prefixes, additions),
    },
  })
  return { status: 200, body: { message, customerSent, staffSent } }
}

const holdLapsed = (reservation: { status?: string | null; heldUntil?: string | null }) =>
  reservation.status === 'expired' ||
  reservation.status === 'cancelled' ||
  (reservation.status === 'held' &&
    (!reservation.heldUntil || Date.parse(String(reservation.heldUntil)) <= Date.now()))

/**
 * Déjà reflété dans la réservation, même si stripe_webhook_events est vide.
 * Pas de seconde confirmation, pas de changement de montant.
 * Un paiement déjà « payé » dont un courrier n’est pas marqué envoyé
 * peut encore être rattrapé une fois. Un PaymentIntent déjà lié veut dire
 * que le résultat a été enregistré (payé ou « à vérifier »). Il n’est pas
 * écrit à l’ouverture du checkout.
 */
function paymentAlreadyReflected(
  reservation: {
    paymentStatus?: string | null
    customerEmailSent?: boolean | null
    staffEmailSent?: boolean | null
    stripePaymentIntentId?: string | null
  },
  paymentIntent: string | null,
) {
  if (reservation.paymentStatus === 'paid') return true
  if (reservation.customerEmailSent === true || reservation.staffEmailSent === true) return true
  return Boolean(paymentIntent && reservation.stripePaymentIntentId === paymentIntent)
}

async function markPaymentToReview(
  payload: Payload,
  reservation: {
    id: number | string
    status?: string | null
    adminNote?: string | null
    expiredAt?: string | null
    stripePaymentIntentId?: string | null
    firstName?: string | null
    lastName?: string | null
    email?: string | null
  },
  checkoutSession: Stripe.Checkout.Session,
  paidCents: number,
  paymentIntent: string | null,
  detail?: string,
) {
  const marker = reviewMarker(checkoutSession.id)
  const already = Boolean(reservation.adminNote?.includes(marker))
  const line = [
    marker,
    `Signalé par le paiement en ligne : ${formatMoney(paidCents)}.`,
    'La place n’est pas confirmée. Le montant n’est pas enregistré comme encaissé.',
    'Ne pas relancer un second paiement pour cette tentative.',
    detail || '',
  ].filter(Boolean).join(' ')
  const updated = await payload.update({
    collection: 'reservations',
    id: reservation.id,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: {
      status: reservation.status === 'cancelled'
        ? 'cancelled'
        : holdLapsed(reservation)
          ? 'expired'
          : reservation.status === 'pending' ||
              reservation.status === 'held' ||
              reservation.status === 'confirmed' ||
              reservation.status === 'expired'
            ? reservation.status
            : undefined,
      paymentStatus: 'exception',
      stripeCheckoutSessionId: checkoutSession.id,
      stripePaymentIntentId: paymentIntent || reservation.stripePaymentIntentId,
      ...(holdLapsed(reservation) ? { expiredAt: reservation.expiredAt || new Date().toISOString() } : {}),
      ...(already ? {} : { adminNote: [reservation.adminNote, line].filter(Boolean).join('\n') }),
    },
  })
  if (!already) {
    await maybeNotifyPaymentReview({
      reservationId: reservation.id,
      firstName: reservation.firstName,
      lastName: reservation.lastName,
      email: reservation.email,
      signaledCents: paidCents,
    }).catch(() => undefined)
  }
  return { reservation: updated, exception: true as const }
}

export async function confirmPaidReservation(
  payload: Payload,
  checkoutSession: Stripe.Checkout.Session,
) {
  const reservation = await findReservationByCheckout(payload, checkoutSession)
  if (!reservation) {
    throw new Error(`Réservation introuvable pour ${checkoutSession.id}`)
  }

  const paidCents = typeof checkoutSession.amount_total === 'number' ? checkoutSession.amount_total : 0
  const paymentIntent =
    typeof checkoutSession.payment_intent === 'string'
      ? checkoutSession.payment_intent
      : checkoutSession.payment_intent?.id || null

  if (checkoutSession.payment_status !== 'paid') {
    return { reservation, unpaid: true as const }
  }

  const reflected = paymentAlreadyReflected(reservation, paymentIntent) || reservation.paymentStatus === 'exception'
  if (reflected) {
    if (reservation.paymentStatus === 'paid' && (reservation.giftCardCents ?? 0) > 0) {
      const { confirmPublicGiftHold } = await import('@/lib/gift-card-public')
      await confirmPublicGiftHold(payload, reservation.id).catch(() => undefined)
    }
    const missingMail =
      reservation.status === 'confirmed' &&
      reservation.paymentStatus === 'paid' &&
      (reservation.customerEmailSent !== true || reservation.staffEmailSent !== true)
    if (missingMail) {
      await retryPaidReservationEmails(payload, reservation.id)
      const after = await payload.findByID({
        collection: 'reservations',
        id: reservation.id,
        depth: 0,
        overrideAccess: true,
      }).catch(() => null)
      if (!after || after.customerEmailSent !== true || after.staffEmailSent !== true) {
        return {
          reservation: after || reservation,
          alreadyReflected: true as const,
          alreadyConfirmed: true as const,
          emailStillMissing: true as const,
        }
      }
    }
    return {
      reservation,
      alreadyReflected: true as const,
      alreadyConfirmed: reservation.status === 'confirmed',
      exception: reservation.paymentStatus === 'exception',
    }
  }

  const note = (line: string) => [reservation.adminNote, line].filter(Boolean).join('\n')

  if (holdLapsed(reservation)) {
    const { releasePublicGiftHolds } = await import('@/lib/gift-card-public')
    await releasePublicGiftHolds(payload, reservation.id).catch(() => undefined)
    return markPaymentToReview(payload, reservation, checkoutSession, paidCents, paymentIntent)
  }

  const giftCardCents = typeof reservation.giftCardCents === 'number' ? reservation.giftCardCents : 0
  const settlement =
    checkoutSession.currency === 'eur'
      ? settlementForStripeAmount(
          {
            paymentMode: reservation.paymentMode,
            totalCents: reservation.totalCents,
            depositCents: reservation.depositCents,
            giftCardCents,
          },
          paidCents,
        )
      : null

  if (!settlement) {
    const expectedDeposit =
      typeof reservation.depositCents === 'number' ? formatMoney(reservation.depositCents) : 'inconnu'
    const expectedTotal = typeof reservation.totalCents === 'number' ? formatMoney(reservation.totalCents) : 'inconnu'
    const updated = await payload.update({
      collection: 'reservations',
      id: reservation.id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        paymentStatus: 'exception',
        stripeCheckoutSessionId: checkoutSession.id,
        stripePaymentIntentId: paymentIntent || reservation.stripePaymentIntentId,
        adminNote: note(
          `Exception : Stripe indique ${formatMoney(paidCents)} (${checkoutSession.currency || 'devise absente'}), attendu l’acompte ${expectedDeposit} ou l’intégralité ${expectedTotal}. Place non confirmée.`,
        ),
      },
    })
    return { reservation: updated, amountMismatch: true as const }
  }

  let updated
  try {
    updated = await payload.update({
      collection: 'reservations',
      id: reservation.id,
      overrideAccess: true,
      data: {
        status: 'confirmed',
        paymentStatus: 'paid',
        paidCents: settlement.paidCents,
        // Avec une carte, le solde est recalculé au débit. Écrire 0 ici ferait
        // reprendre le total de la séance sur le seul complément.
        ...(giftCardCents > 0 ? {} : { balanceCents: settlement.balanceCents }),
        confirmedAt: reservation.confirmedAt || new Date().toISOString(),
        stripeCheckoutSessionId: checkoutSession.id,
        stripePaymentIntentId: paymentIntent,
      },
    })
    if (giftCardCents > 0) {
      const { confirmPublicGiftHold } = await import('@/lib/gift-card-public')
      await confirmPublicGiftHold(payload, reservation.id)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur de confirmation'
    const reviewed = await markPaymentToReview(
      payload,
      reservation,
      checkoutSession,
      paidCents,
      paymentIntent,
      `Confirmation impossible (${message}).`,
    )
    if (giftCardCents > 0) {
      await payload.update({
        collection: 'reservations',
        id: reservation.id,
        overrideAccess: true,
        context: { skipCapacityGuard: true },
        data: {
          status: 'held',
          paymentStatus: 'exception',
          paidCents: 0,
        },
      }).catch(() => undefined)
    }
    return reviewed
  }

  await retryPaidReservationEmails(payload, updated.id)
  return { reservation: updated, alreadyConfirmed: false as const }
}

export async function expireCheckoutReservation(
  payload: Payload,
  checkoutSession: Stripe.Checkout.Session,
) {
  const reservation = await findReservationByCheckout(payload, checkoutSession)
  if (!reservation) return null

  const paymentIntent =
    typeof checkoutSession.payment_intent === 'string'
      ? checkoutSession.payment_intent
      : checkoutSession.payment_intent?.id || null
  const frozen =
    reservation.status === 'confirmed' ||
    reservation.status === 'expired' ||
    reservation.status === 'cancelled' ||
    reservation.paymentStatus === 'paid' ||
    reservation.paymentStatus === 'exception' ||
    reservation.paymentStatus === 'failed' ||
    reservation.customerEmailSent === true ||
    reservation.staffEmailSent === true ||
    Boolean(paymentIntent && reservation.stripePaymentIntentId === paymentIntent)

  // Un expired ne réécrit pas une réservation déjà classée, déjà payée, ou déjà « à vérifier ».
  if (frozen) return { reservation, unchanged: true as const }

  if (checkoutSession.payment_status === 'paid') {
    return confirmPaidReservation(payload, checkoutSession)
  }

  const updated = await payload.update({
    collection: 'reservations',
    id: reservation.id,
    overrideAccess: true,
    context: { skipCapacityGuard: true },
    data: {
      status: 'expired',
      paymentStatus: reservation.paymentStatus === 'paid' ? reservation.paymentStatus : 'failed',
      expiredAt: new Date().toISOString(),
    },
  })
  const { releasePublicGiftHolds } = await import('@/lib/gift-card-public')
  await releasePublicGiftHolds(payload, reservation.id).catch(() => undefined)
  return { reservation: updated, expired: true as const }
}

/** Avant de libérer une retenue échue : interroger Stripe si une session Checkout existe. */
export async function reconcileHeldReservation(payload: Payload, reservation: {
  id: number | string
  status?: string | null
  heldUntil?: string | null
  stripeCheckoutSessionId?: string | null
}) {
  if (reservation.status !== 'held') return null
  const checkoutId = reservation.stripeCheckoutSessionId
  if (!checkoutId) {
    if (reservation.heldUntil && new Date(reservation.heldUntil).getTime() <= Date.now()) {
      return payload.update({
        collection: 'reservations',
        id: reservation.id,
        overrideAccess: true,
        context: { skipCapacityGuard: true },
        data: { status: 'expired', expiredAt: new Date().toISOString(), paymentStatus: 'failed' },
      })
    }
    return null
  }

  if (!stripeConfigured()) {
    console.warn('Retenue Stripe échue : clé de test absente, place conservée jusqu’à réconciliation.', reservation.id)
    return null
  }

  const stripe = getStripe()
  const checkout = await stripe.checkout.sessions.retrieve(checkoutId)

  if (checkout.status === 'complete' && checkout.payment_status === 'paid') {
    return (await confirmPaidReservation(payload, checkout)).reservation
  }

  if (checkout.status === 'open') {
    const expiresAt = checkout.expires_at
      ? new Date(checkout.expires_at * 1000).toISOString()
      : reservation.heldUntil
    if (expiresAt && expiresAt !== reservation.heldUntil) {
      return payload.update({
        collection: 'reservations',
        id: reservation.id,
        overrideAccess: true,
        context: { skipCapacityGuard: true },
        data: { heldUntil: expiresAt },
      })
    }
    return null
  }

  if (checkout.payment_status === 'unpaid' && checkout.status === 'expired') {
    return (await expireCheckoutReservation(payload, checkout))?.reservation || null
  }

  // Paiement asynchrone éventuel encore en cours : ne pas libérer.
  if (checkout.payment_status === 'unpaid' && checkout.status === 'complete') {
    return payload.update({
      collection: 'reservations',
      id: reservation.id,
      overrideAccess: true,
      context: { skipCapacityGuard: true },
      data: {
        paymentStatus: 'pending',
        adminNote: 'Paiement Checkout terminé côté session, statut unpaid — attente événement asynchrone.',
      },
    })
  }

  return null
}

async function fulfillPaidGiftCard(payload: Payload, session: Stripe.Checkout.Session) {
  const result = await fulfillGiftCardCheckout(payload, session)
  const cardId = result && typeof result === 'object' && 'cardId' in result ? result.cardId : null
  const paid = result && typeof result === 'object' && (('activated' in result && result.activated) || ('duplicate' in result && result.duplicate))
  if (paid && (typeof cardId === 'number' || typeof cardId === 'string')) {
    await notifyPurchasedGiftCard(payload, cardId)
  }
  return result
}

async function dispatchStripeEvent(payload: Payload, event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      if (isGiftCardCheckoutSession(session)) {
        if (session.payment_status === 'paid') return fulfillPaidGiftCard(payload, session)
        return { pendingAsync: true as const, session }
      }
      if (session.payment_status === 'paid') {
        return confirmPaidReservation(payload, session)
      }
      return { pendingAsync: true as const, session }
    }
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session
      if (isGiftCardCheckoutSession(session)) {
        if (session.payment_status !== 'paid') return { pendingAsync: true as const, session }
        return fulfillPaidGiftCard(payload, session)
      }
      if (session.payment_status !== 'paid') {
        return { pendingAsync: true as const, session }
      }
      return confirmPaidReservation(payload, session)
    }
    case 'checkout.session.async_payment_failed': {
      const session = event.data.object as Stripe.Checkout.Session
      if (isGiftCardCheckoutSession(session)) return cancelGiftCardCheckout(payload, session)
      return expireCheckoutReservation(payload, session)
    }
    case 'checkout.session.expired': {
      const session = event.data.object as Stripe.Checkout.Session
      if (isGiftCardCheckoutSession(session)) return cancelGiftCardCheckout(payload, session)
      return expireCheckoutReservation(payload, session)
    }
    default:
      return { ignored: true as const, type: event.type }
  }
}

export async function processStripeEvent(payload: Payload, event: Stripe.Event) {
  return withEventLock(payload, event.id, async () => {
    const claim = await claimStripeEvent(payload, event.id, event.type)
    if (claim === 'done') return { duplicate: true as const }
    const result = await dispatchStripeEvent(payload, event)
    if (result && typeof result === 'object' && 'emailStillMissing' in result && result.emailStillMissing) {
      return result
    }
    await completeStripeEvent(payload, event.id)
    return result
  })
}
