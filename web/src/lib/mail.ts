import { arrivalClock, arrivalNoticeForWorkshop, defaultArrivalCopy } from '@/lib/arrival'
import { childNamesMailValue } from '@/lib/child-names'
import { loadSocialLinks, unicaMailHtml, type MailRow } from '@/lib/mail-html'

export type MailResult = { sent: boolean; reason?: string; skipped?: boolean; status?: number; id?: string }

export type MailAudience = { customer?: boolean; staff?: boolean }

const skippedMail = (): MailResult => ({ sent: false, skipped: true })

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').trim()

/** Adresse postale déjà publiée sur les sessions d’atelier. */
const publishedWorkshopAddress = 'UNICA 8 Rue Jean Jaurès 59770 MARLY'

const hasPostalAddress = (value: string) => {
  const folded = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return folded.includes('59770') && folded.includes('jean jaur')
}

/** Garde le lieu de la session. Ajoute l’adresse postale seulement si elle n’y figure pas. */
const lieuValue = (place?: string | null) => {
  const current = clean(place || '')
  if (!current || hasPostalAddress(current)) return current
  return `${current}, ${publishedWorkshopAddress}`
}

const paymentLabel = (status?: string | null) => {
  if (status === 'paid') return 'Payé'
  if (status === 'partial') return 'Partiel'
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
    childFirstNames?: string | null
    paidCents: number
    balanceCents: number
    totalCents?: number | null
    giftCents?: number | null
    /** Présent seulement si un code de carte a été confirmé. Le bon cadeau manuel reste dans giftCents. */
    giftCardCents?: number | null
    practicalInfo?: string | null
    place?: string | null
    phone?: string | null
    reservationId?: number | string | null
    paymentStatus?: string | null
    adminUrl?: string | null
    awaitingOnSitePayment?: boolean
    /** Réservation manuelle : atelier, ou confirmation sans parler d’un paiement en ligne. Absent pour Stripe. */
    confirmationTone?: 'workshop' | 'reserved'
    /** Préfixe d’aperçu, réservé aux essais. Absent en production. */
    subjectPrefix?: string | null
    tone?: string | null
    startsAt?: string | null
    arrivalLeadMinutes?: number | null
    arrivalNotice?: string | null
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

  const workshop = args.confirmationTone === 'workshop'
  const reserved = args.confirmationTone === 'reserved'
  const onSite = !workshop && !reserved && args.awaitingOnSitePayment === true
  const balanceDue = args.balanceCents > 0
  const paymentNote = balanceDue
    ? workshop
      ? 'Le règlement s’effectue directement à l’atelier.'
      : onSite
        ? 'Le règlement se fera sur place, le jour de l’atelier.'
        : ''
    : ''
  const opening = paymentNote
    ? `Votre réservation est confirmée. ${paymentNote}`
    : workshop || reserved || onSite
      ? 'Votre réservation est confirmée.'
      : 'Votre paiement est confirmé.'
  const collectOnSite = (workshop || onSite) && balanceDue
  const staffSubject = collectOnSite
    ? 'UNICA — réservation à encaisser sur place'
    : reserved || workshop || onSite
      ? 'UNICA — réservation d’atelier'
      : 'UNICA — réservation d’atelier payée'
  const staffOpening = paymentNote
    ? `Nouvelle réservation confirmée. ${paymentNote}`
    : 'Nouvelle réservation d’atelier.'

  const leadMinutes = args.arrivalLeadMinutes ?? defaultArrivalCopy.leadMinutes
  const notice = arrivalNoticeForWorkshop(args.arrivalNotice ?? defaultArrivalCopy.notice, args.workshopTitle)
  const clock = args.startsAt ? arrivalClock(args.startsAt, leadMinutes) : ''
  const facts = bookingFacts(args, clock)
  const rows = bookingRows(args, clock)
  const social = await loadSocialLinks()
  const hello = greeting(args.firstName)
  const signature = 'À très bientôt,\nMarie'
  const drafted = customerMail?.text || `Bonjour,\n\n${opening} Récapitulatif de la réservation :\n\n${facts}\n`
  const withNotice = insertArrivalNotice(drafted, notice)
  const withFacts = withNotice.includes('Référence :') ? withNotice : `${withNotice.trim()}\n\n${facts}`
  const customerText = `${withGreeting(ensureArrivalClock(withFacts, clock), hello)}\n\n${signature}\n`
  const staffText = `${staffOpening}\n\n${staffFacts(args, facts)}\n`
  const customerHtml = unicaMailHtml({
    eyebrow: 'Votre réservation',
    title: workshop || onSite ? 'À très bientôt à l’atelier' : 'Votre place est confirmée',
    intro: proseBeforeFields(customerText) || `${hello}\n\n${opening}`,
    rows,
    tone: args.tone || 'plum',
    signature,
    social,
  })
  const staffHtml = unicaMailHtml({
    eyebrow: 'Pour Marie',
    title: workshop || onSite ? 'À encaisser sur place' : 'Réservation confirmée',
    intro: staffOpening,
    rows: staffRows(args, rows),
    tone: args.tone || 'plum',
    social,
  })
  const customerTo = clean(args.toCustomer)
  const staffReason = notify ? '' : 'Configuration d’envoi incomplète : BOOKING_NOTIFY_EMAIL.'

  const [customer, staff] = await Promise.all([
    !wantCustomer
      ? Promise.resolve(skippedMail())
      : customerTo
        ? postResend({
            key,
            from,
            to: customerTo,
            subject: `${args.subjectPrefix || ''}${customerMail?.subject || 'UNICA — confirmation de votre réservation'}`,
            text: customerText,
            html: customerHtml,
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
            text: staffText,
            html: staffHtml,
          }),
  ])

  return { customer, staff }
}

/** Prénom saisi, sans nom inventé. */
export const greeting = (firstName?: string | null) => {
  const name = clean(firstName || '')
  if (!name) return 'Bonjour,'
  return `Bonjour ${name},`
}

const withGreeting = (text: string, hello: string) =>
  /^Bonjour\b/i.test(text.trimStart()) ? text.replace(/^Bonjour[^\n]*/, hello) : `${hello}\n\n${text}`

const insertArrivalNotice = (text: string, notice: string) => {
  const block = notice.trim()
  if (!block || text.includes(block)) return text
  const lines = text.split('\n')
  const index = lines.findIndex((line) => /^[^:\n]{2,40} : /.test(line.trim()))
  if (index === -1) return `${text.trim()}\n\n${block}\n`
  return `${lines.slice(0, index).join('\n').trimEnd()}\n\n${block}\n\n${lines.slice(index).join('\n')}`
}

const ensureArrivalClock = (text: string, clock: string) => {
  if (!clock || /^Arrivée :/m.test(text)) return text
  if (/^Date :/m.test(text)) return text.replace(/^(Date :.*)$/m, `$1\nArrivée : ${clock}`)
  return `${text.trim()}\nArrivée : ${clock}\n`
}

const proseBeforeFields = (text: string) => {
  const lines: string[] = []
  for (const line of text.split('\n')) {
    if (/^[^:\n]{2,40} : /.test(line.trim())) break
    lines.push(line)
  }
  return lines.join('\n').trim()
}

export const giftMailLine = (giftCents?: number | null): MailRow | null =>
  typeof giftCents === 'number' && giftCents > 0
    ? { label: 'Bon cadeau', value: formatMoney(giftCents) }
    : null

/** Sans code confirmé, une seule ligne « Bon cadeau » comme avant. */
export function giftCoverageRows(giftCents?: number | null, giftCardCents?: number | null): MailRow[] {
  const card = typeof giftCardCents === 'number' && giftCardCents > 0 ? giftCardCents : 0
  if (card <= 0) {
    const line = giftMailLine(giftCents)
    return line ? [line] : []
  }
  const totalGift = typeof giftCents === 'number' && giftCents > 0 ? giftCents : card
  const manual = Math.max(0, totalGift - card)
  const rows: MailRow[] = [{ label: 'Carte cadeau', value: formatMoney(card) }]
  if (manual > 0) rows.push({ label: 'Bon cadeau', value: formatMoney(manual) })
  return rows
}

const bookingRows = (args: {
  workshopTitle: string
  whenLabel: string
  place?: string | null
  participants: number
  childFirstNames?: string | null
  paidCents: number
  balanceCents: number
  totalCents?: number | null
  giftCents?: number | null
  giftCardCents?: number | null
}, clock?: string): MailRow[] => {
  const coverage = giftCoverageRows(args.giftCents, args.giftCardCents)
  const giftApplied = typeof args.giftCents === 'number' && args.giftCents > 0 ? args.giftCents : 0
  const total = args.totalCents ?? args.paidCents + args.balanceCents + giftApplied
  const children = childNamesMailValue(args.childFirstNames)
  return [
    { label: 'Atelier', value: clean(args.workshopTitle) },
    { label: 'Date et horaires', value: clean(args.whenLabel) },
    ...(clock ? [{ label: 'Arrivée', value: clock }] : []),
    { label: 'Lieu', value: lieuValue(args.place) },
    { label: 'Participants', value: String(args.participants) },
    ...(children ? [{ label: 'Enfants', value: children }] : []),
    ...(args.paidCents > 0 ? [{ label: 'Déjà payé', value: formatMoney(args.paidCents) }] : []),
    ...coverage,
    ...(args.balanceCents > 0 ? [{ label: 'Reste à payer', value: formatMoney(args.balanceCents), emphasis: true }] : []),
    ...(total > 0 ? [{ label: 'Total', value: formatMoney(total) }] : []),
  ]
}

const staffRows = (
  args: { firstName: string; lastName: string; toCustomer: string; phone?: string | null; paymentStatus?: string | null; reservationId?: number | string | null; adminUrl?: string | null },
  rows: MailRow[],
): MailRow[] => [
  { label: 'Référence', value: args.reservationId ? String(args.reservationId) : '' },
  { label: 'Prénom', value: clean(args.firstName) },
  { label: 'Nom', value: clean(args.lastName) },
  ...rows,
  { label: 'E-mail', value: clean(args.toCustomer) },
  { label: 'Téléphone', value: clean(args.phone || '') },
  { label: 'Paiement', value: paymentLabel(args.paymentStatus) },
  { label: 'Fiche', value: clean(args.adminUrl || '') },
]

function bookingFacts(args: {
  firstName: string
  lastName: string
  workshopTitle: string
  whenLabel: string
  participants: number
  childFirstNames?: string | null
  paidCents: number
  balanceCents: number
  totalCents?: number | null
  giftCents?: number | null
  giftCardCents?: number | null
  practicalInfo?: string | null
  place?: string | null
  reservationId?: number | string | null
}, clock?: string) {
  const coverage = giftCoverageRows(args.giftCents, args.giftCardCents)
  const giftApplied = typeof args.giftCents === 'number' && args.giftCents > 0 ? args.giftCents : 0
  const total = args.totalCents ?? args.paidCents + args.balanceCents + giftApplied
  const lines = [
    args.reservationId ? `Référence : ${args.reservationId}` : '',
    `Prénom : ${clean(args.firstName)}`,
    `Nom : ${clean(args.lastName)}`,
    `Atelier : ${clean(args.workshopTitle)}`,
    `Date : ${clean(args.whenLabel)}`,
    clock ? `Arrivée : ${clock}` : '',
    args.place ? `Lieu : ${lieuValue(args.place)}` : '',
    `Participants : ${args.participants}`,
    childNamesMailValue(args.childFirstNames) ? `Enfants : ${childNamesMailValue(args.childFirstNames)}` : '',
    total > 0 ? `Montant total : ${formatMoney(total)}` : '',
    args.paidCents > 0 ? `Déjà payé : ${formatMoney(args.paidCents)}` : '',
    ...coverage.map((row) => `${row.label} : ${row.value}`),
    args.balanceCents > 0 ? `Solde restant : ${formatMoney(args.balanceCents)}` : '',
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
  html?: string
  replyTo?: string
}): Promise<MailResult> {
  let reason = 'L’appel à Resend a échoué.'
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + args.key, 'Content-Type': 'application/json', 'User-Agent': 'unica-mosaic' },
        body: JSON.stringify({
          from: args.from,
          to: [args.to],
          subject: args.subject,
          text: args.text,
          ...(args.html ? { html: args.html } : {}),
          ...(args.replyTo ? { reply_to: args.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      })
      if (result.ok) {
        let id: string | undefined
        try {
          const body = (await result.json()) as { id?: unknown }
          if (typeof body.id === 'string') id = body.id
        } catch {
          id = undefined
        }
        return { sent: true, status: result.status, id }
      }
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
