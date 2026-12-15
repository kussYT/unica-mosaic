export type MailResult = { sent: boolean; reason?: string; skipped?: boolean }

export type MailAudience = { customer?: boolean; staff?: boolean }

const skippedMail = (): MailResult => ({ sent: false, skipped: true })

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').trim()

const paymentLabel = (status?: string | null) => {
  if (status === 'paid') return 'Payé'
  if (status === 'pending') return 'En attente'
  if (status === 'unpaid') return 'Non payé'
  if (status === 'refunded') return 'Remboursé'
  if (status === 'exception') return 'À vérifier'
  return status ? clean(status) : 'Non précisé'
}

/** À n’appeler qu’après un paiement confirmé, ou un renvoi manuel. Sans clé ou expéditeur : aucun succès. */
export async function sendBookingEmails(
  args: {
    toCustomer: string
    firstName: string
    lastName: string
    workshopTitle: string
    whenLabel: string
    participants: number
    paidCents: number
    balanceCents: number
    totalCents?: number | null
    practicalInfo?: string | null
    place?: string | null
    phone?: string | null
    reservationId?: number | string | null
    paymentStatus?: string | null
    adminUrl?: string | null
    awaitingOnSitePayment?: boolean
  },
  audience?: MailAudience,
  customerMail?: { subject: string; text: string },
): Promise<{ customer: MailResult; staff: MailResult }> {
  const wantCustomer = audience?.customer !== false
  const wantStaff = audience?.staff !== false
  if (!wantCustomer && !wantStaff) return { customer: skippedMail(), staff: skippedMail() }

  const key = process.env.RESEND_API_KEY?.trim() ?? ''
  const from = process.env.BOOKING_FROM_EMAIL?.trim() || process.env.CONTACT_FROM_EMAIL?.trim() || ''
  const notify = process.env.BOOKING_NOTIFY_EMAIL?.trim() ?? ''
  const missing: string[] = []
  if (!key) missing.push('RESEND_API_KEY')
  if (!from) missing.push('BOOKING_FROM_EMAIL ou CONTACT_FROM_EMAIL')
  if (missing.length) {
    const reason = `Configuration d’envoi incomplète : ${missing.join(', ')}.`
    return {
      customer: wantCustomer ? { sent: false, reason } : skippedMail(),
      staff: wantStaff ? { sent: false, reason } : skippedMail(),
    }
  }

  const facts = bookingFacts(args)
  const customerTo = clean(args.toCustomer)
  const staffReason = notify ? '' : 'Configuration d’envoi incomplète : BOOKING_NOTIFY_EMAIL.'
  const opening = args.awaitingOnSitePayment
    ? 'Votre réservation est confirmée. Le règlement se fera sur place, le jour de l’atelier.'
    : 'Votre paiement est confirmé.'
  const staffSubject = args.awaitingOnSitePayment
    ? 'UNICA — réservation à encaisser sur place'
    : 'UNICA — réservation d’atelier payée'
  const staffOpening = args.awaitingOnSitePayment
    ? 'Nouvelle réservation confirmée. Le paiement reste à encaisser sur place.'
    : 'Nouvelle réservation d’atelier.'

  const [customer, staff] = await Promise.all([
    !wantCustomer
      ? Promise.resolve(skippedMail())
      : customerTo
        ? postResend({
            key,
            from,
            to: customerTo,
            subject: customerMail?.subject || 'UNICA — confirmation de votre réservation',
            text: customerMail?.text || `Bonjour,\n\n${opening} Récapitulatif de la réservation :\n\n${facts}\n`,
          })
        : Promise.resolve({ sent: false as const, reason: 'Adresse du client absente.' }),
    !wantStaff
      ? Promise.resolve(skippedMail())
      : !notify
        ? Promise.resolve({ sent: false as const, reason: staffReason })
        : postResend({
            key,
            from,
            to: notify,
            replyTo: customerTo || undefined,
            subject: staffSubject,
            text: `${staffOpening}\n\n${staffFacts(args, facts)}\n`,
          }),
  ])

  return { customer, staff }
}

function bookingFacts(args: {
  firstName: string
  lastName: string
  workshopTitle: string
  whenLabel: string
  participants: number
  paidCents: number
  balanceCents: number
  totalCents?: number | null
  practicalInfo?: string | null
  place?: string | null
  reservationId?: number | string | null
}) {
  const total = args.totalCents ?? args.paidCents + args.balanceCents
  const lines = [
    args.reservationId ? `Référence : ${args.reservationId}` : '',
    `Prénom : ${clean(args.firstName)}`,
    `Nom : ${clean(args.lastName)}`,
    `Atelier : ${clean(args.workshopTitle)}`,
    `Date : ${clean(args.whenLabel)}`,
    args.place ? `Lieu : ${clean(args.place)}` : '',
    `Participants : ${args.participants}`,
    `Montant total : ${formatMoney(total)}`,
    `Montant payé : ${formatMoney(args.paidCents)}`,
    `Solde restant : ${formatMoney(args.balanceCents)}`,
  ].filter(Boolean)
  const practical = args.practicalInfo ? clean(args.practicalInfo) : ''
  if (practical) lines.push(`Informations pratiques : ${practical}`)
  return lines.join('\n')
}

function staffFacts(
  args: { phone?: string | null; toCustomer: string; paymentStatus?: string | null; adminUrl?: string | null },
  facts: string,
) {
  const lines = [
    facts,
    `E-mail : ${clean(args.toCustomer)}`,
    args.phone ? `Téléphone : ${clean(args.phone)}` : '',
    `Statut du paiement : ${paymentLabel(args.paymentStatus)}`,
    args.adminUrl ? `Back-office : ${clean(args.adminUrl)}` : '',
  ].filter(Boolean)
  return lines.join('\n')
}

const transientStatus = (status: number) => status === 408 || status === 429 || status >= 500

async function postResend(args: {
  key: string
  from: string
  to: string
  subject: string
  text: string
  replyTo?: string
}): Promise<MailResult> {
  let reason = 'L’appel à Resend a échoué.'
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + args.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: args.from,
          to: [args.to],
          subject: args.subject,
          text: args.text,
          ...(args.replyTo ? { reply_to: args.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      })
      if (result.ok) return { sent: true }
      reason = await resendRefusal(result)
      if (!transientStatus(result.status) || attempt === 3) return { sent: false, reason }
    } catch {
      reason = 'L’appel à Resend a échoué.'
      if (attempt === 3) return { sent: false, reason }
    }
    await new Promise((resolve) => setTimeout(resolve, 200 * attempt))
  }
  return { sent: false, reason }
}

async function resendRefusal(result: Response) {
  let detail = ''
  try {
    const body = (await result.json()) as { message?: unknown }
    if (typeof body?.message === 'string') detail = body.message.replace(/\s+/g, ' ').trim().slice(0, 160)
  } catch {
    detail = ''
  }
  return detail
    ? `Resend a refusé l’envoi (${result.status}) : ${detail}`
    : `Resend a refusé l’envoi (${result.status}).`
}

export const formatMoney = (cents: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100)
