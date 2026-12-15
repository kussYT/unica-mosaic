import { formatMoney } from '@/lib/mail'

export type PaymentReviewNotice = {
  reservationId: number | string
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  signaledCents: number
}

/** Paiement reçu, réservation encore ouverte. L’alerte Payload s’appuie là-dessus. */
export function showsCollectedUnconfirmed(doc: {
  status?: string | null
  paymentStatus?: string | null
  stripePaymentIntentId?: string | null
}) {
  if (doc.paymentStatus === 'exception') return true
  return doc.status === 'held' && Boolean(doc.stripePaymentIntentId)
}

/** Texte préparé pour Marie. La place n’est pas confirmée, le montant n’est pas passé en « payé ». */
export function paymentReviewStaffText(notice: PaymentReviewNotice) {
  const who = [notice.firstName, notice.lastName].filter(Boolean).join(' ') || 'Client'
  return [
    'Paiement à vérifier.',
    `Référence : ${notice.reservationId}.`,
    `Personne : ${who}.`,
    notice.email ? `E-mail : ${notice.email}.` : '',
    `Montant signalé : ${formatMoney(notice.signaledCents)}.`,
    'Un paiement en ligne est arrivé. La réservation n’est pas confirmée : traitez-la à la main.',
    'La place n’est pas confirmée.',
    'Le montant n’est pas enregistré comme encaissé.',
    'Ne pas relancer un second paiement pour cette tentative.',
  ].filter(Boolean).join('\n')
}

/**
 * Notification préparée, non envoyée tant que RESERVATION_REVIEW_NOTIFY n’est pas « true ».
 * Le cas réel ne part pas tant que Marius n’a pas validé cet envoi.
 */
export async function maybeNotifyPaymentReview(notice: PaymentReviewNotice) {
  const text = paymentReviewStaffText(notice)
  if (process.env.RESERVATION_REVIEW_NOTIFY !== 'true') {
    return { sent: false, prepared: true as const, text }
  }

  const key = process.env.RESEND_API_KEY?.trim() ?? ''
  const from = process.env.BOOKING_FROM_EMAIL?.trim() || process.env.CONTACT_FROM_EMAIL?.trim() || ''
  const notify = process.env.BOOKING_NOTIFY_EMAIL?.trim() ?? ''
  if (!key || !from || !notify) {
    return {
      sent: false,
      prepared: true as const,
      text,
      reason: 'Notification préparée, non envoyée : expéditeur ou destinataire manquant.',
    }
  }

  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'User-Agent': 'unica-mosaic',
      },
      body: JSON.stringify({
        from,
        to: [notify],
        subject: 'UNICA — paiement à vérifier',
        text,
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!result.ok) {
      return { sent: false, prepared: true as const, text, reason: 'L’envoi à Marie a été refusé.' }
    }
    return { sent: true, prepared: true as const, text }
  } catch {
    return { sent: false, prepared: true as const, text, reason: 'L’envoi à Marie a échoué.' }
  }
}
