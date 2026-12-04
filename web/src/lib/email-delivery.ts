export const ALREADY_SENT_MESSAGE =
  'Les deux e-mails ont déjà été envoyés. Aucun nouveau message n’est parti.'

export type EmailActionResult = {
  status: number
  body: {
    message: string
    customerSent: boolean
    staffSent: boolean
  }
}

export function combineRecipient(alreadySent: boolean, result: { sent: boolean; skipped?: boolean }) {
  if (alreadySent) return true
  return result.sent === true && result.skipped !== true
}

/** Date posée seulement quand les deux destinataires ont vraiment reçu le message. */
export function confirmationStamp(bothSent: boolean, previous: string | null | undefined, now: string) {
  if (!bothSent) return null
  return previous || now
}

export function knownReservationRecipients(doc: {
  customerEmailSent?: boolean | null
  staffEmailSent?: boolean | null
  confirmationEmailSentAt?: string | null
  adminNote?: string | null
}) {
  let customerSent = doc.customerEmailSent === true
  let staffSent = doc.staffEmailSent === true
  const note = doc.adminNote || ''
  if (!customerSent && doc.confirmationEmailSentAt) {
    const failed = note.includes('E-mail client non envoyé')
    const sent = note.includes('E-mail client envoyé.')
    if (sent && !failed) customerSent = true
  }
  if (!staffSent && doc.confirmationEmailSentAt) {
    const failed = note.includes('Notification Marie non envoyée')
    const sent = note.includes('Notification Marie envoyée.')
    if (sent && !failed) staffSent = true
  }
  return { customerSent, staffSent }
}

export function noteWithoutPrefix(note: string | null | undefined, prefixes: string[], additions: string[]) {
  const kept = (note || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !prefixes.some((prefix) => line.startsWith(prefix)))
  for (const line of additions) {
    if (!kept.includes(line)) kept.push(line)
  }
  return kept.join('\n')
}

export function describeResend(input: {
  eligible: boolean
  ineligibleMessage: string
  beforeCustomer: boolean
  beforeStaff: boolean
  afterCustomer: boolean
  afterStaff: boolean
  customerSuccess: string
  staffSuccess: string
  customerFailure: string
  staffFailure: string
}) {
  if (!input.eligible) return input.ineligibleMessage
  if (input.beforeCustomer && input.beforeStaff) return ALREADY_SENT_MESSAGE
  const lines: string[] = []
  if (!input.beforeCustomer) lines.push(input.afterCustomer ? input.customerSuccess : input.customerFailure)
  if (!input.beforeStaff) lines.push(input.afterStaff ? input.staffSuccess : input.staffFailure)
  return lines.filter((line, index) => lines.indexOf(line) === index).join('\n')
}

export function failureLine(prefix: string, reason?: string) {
  if (reason?.startsWith('E-mail non envoyé')) return reason
  return `${prefix} : ${reason || 'raison inconnue.'}`
}
