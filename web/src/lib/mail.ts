export type MailResult = { sent: boolean; reason?: string; skipped?: boolean }

export type MailAudience = { customer?: boolean; staff?: boolean }

const skippedMail = (): MailResult => ({ sent: false, skipped: true })

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').trim()

/** À n’appeler qu’après un paiement confirmé. Sans clé, expéditeur ou destinataire : aucun succès. */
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
    practicalInfo?: string | null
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
  if (!notify) missing.push('BOOKING_NOTIFY_EMAIL')
  if (missing.length) {
    const reason = `Configuration d’envoi incomplète : ${missing.join(', ')}.`
    return {
      customer: wantCustomer ? { sent: false, reason } : skippedMail(),
      staff: wantStaff ? { sent: false, reason } : skippedMail(),
    }
  }

  const facts = bookingFacts(args)
  const customerTo = clean(args.toCustomer)

  const [customer, staff] = await Promise.all([
    !wantCustomer
      ? Promise.resolve(skippedMail())
      : customerTo
        ? postResend({
            key,
            from,
            to: customerTo,
            subject: customerMail?.subject || 'UNICA — confirmation de votre réservation',
            text: customerMail?.text || `Bonjour,\n\nVotre paiement est confirmé. Récapitulatif de la réservation :\n\n${facts}\n`,
          })
        : Promise.resolve({ sent: false as const, reason: 'Adresse du client absente.' }),
    !wantStaff
      ? Promise.resolve(skippedMail())
      : postResend({
          key,
          from,
          to: notify,
          replyTo: customerTo || undefined,
          subject: 'UNICA — réservation d’atelier payée',
          text: `Paiement confirmé pour une réservation d’atelier.\n\n${facts}\n`,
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
  practicalInfo?: string | null
}) {
  const lines = [
    `Prénom : ${clean(args.firstName)}`,
    `Nom : ${clean(args.lastName)}`,
    `Atelier : ${clean(args.workshopTitle)}`,
    `Date : ${clean(args.whenLabel)}`,
    `Participants : ${args.participants}`,
    `Montant payé : ${formatMoney(args.paidCents)}`,
    `Solde restant : ${formatMoney(args.balanceCents)}`,
  ]
  const practical = args.practicalInfo ? clean(args.practicalInfo) : ''
  if (practical) lines.push(`Informations pratiques : ${practical}`)
  return lines.join('\n')
}

async function postResend(args: {
  key: string
  from: string
  to: string
  subject: string
  text: string
  replyTo?: string
}): Promise<MailResult> {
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
    return { sent: false, reason: await resendRefusal(result) }
  } catch {
    return { sent: false, reason: 'L’appel à Resend a échoué.' }
  }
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
