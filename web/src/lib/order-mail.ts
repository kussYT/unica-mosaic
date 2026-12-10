import { formatEuros } from '@/lib/calendar'

export type MailResult = { sent: boolean; reason?: string; skipped?: boolean }

export type KitOrderMail = {
  toCustomer: string
  firstName: string
  lastName: string
  kitTitle: string
  quantity: number
  paidCents: number
}

export type OrderMailConfig = { key: string; from: string; notify: string }

/** Même exigence que le contact privé : sans clé, expéditeur et destinataire atelier, aucun envoi. */
export function orderMailConfig(): OrderMailConfig | null {
  const key = process.env.RESEND_API_KEY || ''
  const from = process.env.BOOKING_FROM_EMAIL || process.env.CONTACT_FROM_EMAIL || ''
  const notify = process.env.BOOKING_NOTIFY_EMAIL || ''
  if (!key || !from || !notify) return null
  return { key, from, notify }
}

export const kitOrderMailText = (mail: KitOrderMail) =>
  [
    'Commande Mosaic Kids',
    `Prénom : ${mail.firstName}`,
    `Nom : ${mail.lastName}`,
    `Kit : ${mail.kitTitle}`,
    `Quantité : ${mail.quantity}`,
    `Montant payé : ${formatEuros(mail.paidCents)}`,
    'Remise : à confirmer avec l’atelier. Aucun montant de livraison n’est ajouté.',
  ].join('\n')

const postMail = async (
  config: OrderMailConfig,
  message: { to: string; subject: string; text: string; replyTo: string },
): Promise<MailResult> => {
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        reply_to: message.replyTo,
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (result.ok) return { sent: true }
    return { sent: false, reason: 'Le service d’envoi a refusé le message.' }
  } catch {
    return { sent: false, reason: 'Le service d’envoi n’a pas répondu.' }
  }
}

/** Deux messages après un paiement réel. Sans configuration complète, sent reste faux. */
export async function sendKitOrderEmails(
  mail: KitOrderMail,
  audience?: { customer?: boolean; staff?: boolean },
  customerMail?: { subject: string; text: string },
): Promise<{ customer: MailResult; staff: MailResult }> {
  const wantCustomer = audience?.customer !== false
  const wantStaff = audience?.staff !== false
  const skipped = (): MailResult => ({ sent: false, skipped: true })
  if (!wantCustomer && !wantStaff) return { customer: skipped(), staff: skipped() }

  const config = orderMailConfig()
  if (!config) {
    const reason =
      'Envoi non configuré : RESEND_API_KEY, BOOKING_FROM_EMAIL ou CONTACT_FROM_EMAIL, et BOOKING_NOTIFY_EMAIL sont requis.'
    console.info('[order-mail] non envoyé', reason)
    return {
      customer: wantCustomer ? { sent: false, reason } : skipped(),
      staff: wantStaff ? { sent: false, reason } : skipped(),
    }
  }

  const text = kitOrderMailText(mail)
  const customer = wantCustomer
    ? await postMail(config, {
        to: mail.toCustomer,
        subject: customerMail?.subject || 'UNICA — votre commande de kit',
        text: customerMail?.text || text,
        replyTo: config.notify,
      })
    : skipped()
  const staff = wantStaff
    ? await postMail(config, {
        to: config.notify,
        subject: 'UNICA — commande de kit payée',
        text,
        replyTo: mail.toCustomer,
      })
    : skipped()
  if ((wantCustomer && !customer.sent) || (wantStaff && !staff.sent)) {
    console.info('[order-mail] envoi incomplet', {
      customer: customer.sent,
      staff: staff.sent,
    })
  }
  return { customer, staff }
}
