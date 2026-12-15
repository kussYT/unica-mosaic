import { loadSocialLinks, unicaMailHtml, type MailRow } from '@/lib/mail-html'
import { buildGiftCardPdf, giftCardExpiryLabel, giftCardOfferLabel } from '@/lib/gift-card-pdf'

/** Adresse déjà publiée sur les confirmations d’atelier. */
const workshopAddress = 'UNICA 8 Rue Jean Jaurès 59770 MARLY'

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').trim()

export type GiftCardMailKind = 'buyer' | 'card' | 'staff'

export type GiftCardDeliveryStatus = 'sent' | 'failed'

/** Ligne enregistrable. Un échec n’efface pas la carte ni son code. */
export type GiftCardDelivery = {
  sentAt: string
  recipient: string
  kind: GiftCardMailKind
  status: GiftCardDeliveryStatus
  resendId: string
  detail: string
}

export type GiftCardMailCard = {
  code: string
  theme: 'kids' | 'adults'
  kind: 'workshop' | 'amount'
  workshopTitle?: string | null
  workshopTone?: string | null
  place?: string | null
  amountCents?: number | null
  buyerName: string
  buyerEmail?: string | null
  recipientName?: string | null
  fromName: string
  deliveryEmail?: string | null
  message?: string | null
  howToUse?: string | null
  expiresAt?: string | null
}

export type GiftCardSendOptions = {
  /** Défaut : les trois courriers. */
  kinds?: GiftCardMailKind[]
  /** Renvoi : même code, nouvel essai. Les envois déjà réussis sont sautés si force est faux. */
  force?: boolean
  alreadySent?: GiftCardMailKind[]
  /** Aperçu : tout part vers cette adresse, jamais vers un client ni vers Marie. */
  redirectTo?: string | null
  subjectPrefix?: string | null
  now?: Date
}

const skipped = (kind: GiftCardMailKind, to: string, now: string, detail: string): GiftCardDelivery => ({
  sentAt: now,
  recipient: to,
  kind,
  status: 'failed',
  resendId: '',
  detail,
})

const rowsOf = (pairs: Array<[string, string | null | undefined]>): MailRow[] =>
  pairs
    .map(([label, value]) => ({ label, value: clean(value || '') }))
    .filter((row) => row.value)

const lieu = (place?: string | null) => {
  const current = clean(place || '')
  if (!current) return workshopAddress
  const folded = current.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (folded.includes('59770') && folded.includes('jean jaur')) return current
  return `${current}, ${workshopAddress}`
}

const offer = (card: GiftCardMailCard) =>
  giftCardOfferLabel({ kind: card.kind, workshopTitle: card.workshopTitle, amountCents: card.amountCents })

async function postResend(args: {
  key: string
  from: string
  to: string
  subject: string
  text: string
  html: string
  replyTo?: string
  attachments?: { filename: string; content: Buffer }[]
}): Promise<{ sent: boolean; id: string; reason: string }> {
  let reason = 'L’appel à Resend a échoué.'
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${args.key}`, 'Content-Type': 'application/json', 'User-Agent': 'unica-mosaic' },
        body: JSON.stringify({
          from: args.from,
          to: [args.to],
          subject: args.subject,
          text: args.text,
          html: args.html,
          ...(args.replyTo ? { reply_to: args.replyTo } : {}),
          ...(args.attachments?.length
            ? {
                attachments: args.attachments.map((file) => ({
                  filename: file.filename,
                  content: file.content.toString('base64'),
                })),
              }
            : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      })
      if (result.ok) {
        let id = ''
        try {
          const body = (await result.json()) as { id?: unknown }
          if (typeof body.id === 'string') id = body.id
        } catch {
          id = ''
        }
        return { sent: true, id, reason: '' }
      }
      let detail = ''
      try {
        const body = (await result.json()) as { message?: unknown }
        if (typeof body.message === 'string') detail = body.message.replace(/\s+/g, ' ').trim().slice(0, 160)
      } catch {
        detail = ''
      }
      reason = detail ? `Resend a refusé l’envoi (${result.status}) : ${detail}` : `Resend a refusé l’envoi (${result.status}).`
      if (result.status !== 408 && result.status !== 429 && result.status < 500) return { sent: false, id: '', reason }
    } catch {
      reason = 'L’appel à Resend a échoué.'
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 200 * attempt))
  }
  return { sent: false, id: '', reason }
}

const pdfFilename = (theme: 'kids' | 'adults', code: string) => {
  const safe = code.replace(/[^A-Za-z0-9-]+/g, '').slice(0, 40) || 'carte'
  return theme === 'kids' ? `carte-cadeau-kids-${safe}.pdf` : `carte-cadeau-adultes-${safe}.pdf`
}

export async function sendGiftCardEmails(
  card: GiftCardMailCard,
  options: GiftCardSendOptions = {},
): Promise<GiftCardDelivery[]> {
  const now = (options.now ?? new Date()).toISOString()
  const kinds = options.kinds ?? (['buyer', 'card', 'staff'] as GiftCardMailKind[])
  const sentAlready = new Set(options.alreadySent ?? [])
  const key = process.env.RESEND_API_KEY?.trim() ?? ''
  const from = process.env.BOOKING_FROM_EMAIL?.trim() || process.env.CONTACT_FROM_EMAIL?.trim() || ''
  const notify = process.env.BOOKING_NOTIFY_EMAIL?.trim() ?? ''
  const redirect = clean(options.redirectTo || '')
  const prefix = options.subjectPrefix || ''
  const social = await loadSocialLinks()
  const tone = card.workshopTone || (card.theme === 'kids' ? 'pink' : 'plum')
  const expiry = giftCardExpiryLabel(card.expiresAt)
  const offerLabel = offer(card)
  const place = lieu(card.place)
  const facts: Array<[string, string]> = [
    ['Offert par', card.fromName],
    ['Bénéficiaire', card.recipientName || ''],
    [card.kind === 'workshop' ? 'Atelier' : 'Montant', offerLabel],
    ['Date de validité', expiry],
    ['Code', card.code],
    ['Lieu', place],
  ]

  const missing: string[] = []
  if (!key) missing.push('RESEND_API_KEY')
  if (!from) missing.push('BOOKING_FROM_EMAIL ou CONTACT_FROM_EMAIL')
  const configReason = missing.length ? `Configuration d’envoi incomplète : ${missing.join(', ')}.` : ''

  const pdf = kinds.includes('card')
    ? Buffer.from(
        await buildGiftCardPdf({
          theme: card.theme,
          fromName: card.fromName,
          recipientName: card.recipientName,
          offer: offerLabel,
          expiresOn: expiry,
          code: card.code,
        }),
      )
    : null

  const deliveries: GiftCardDelivery[] = []

  for (const kind of kinds) {
    if (!options.force && sentAlready.has(kind)) continue
    if (configReason) {
      deliveries.push(skipped(kind, '', now, configReason))
      continue
    }

    const buyerTo = redirect || clean(card.buyerEmail || '')
    const cardTo = redirect || clean(card.deliveryEmail || card.buyerEmail || '')
    const staffTo = redirect || notify
    const to = kind === 'buyer' ? buyerTo : kind === 'card' ? cardTo : staffTo
    if (!to) {
      const why = kind === 'staff' ? 'Configuration d’envoi incomplète : BOOKING_NOTIFY_EMAIL.' : 'Adresse absente.'
      deliveries.push(skipped(kind, '', now, why))
      continue
    }

    const helloName = kind === 'card' ? card.recipientName || card.buyerName : card.buyerName
    const hello = helloName ? `Bonjour ${clean(helloName)},` : 'Bonjour,'
    let subject = ''
    let title = ''
    let eyebrow = ''
    let intro = ''
    let note = ''
    const rows = rowsOf(
      kind === 'staff'
        ? [...facts, ['Acheteur', card.buyerName], ['E-mail d’envoi', card.deliveryEmail || card.buyerEmail || '']]
        : facts,
    )

    if (kind === 'buyer') {
      eyebrow = 'Votre achat'
      title = 'Votre carte cadeau est confirmée'
      subject = `${prefix}UNICA — confirmation de votre carte cadeau`
      intro = `${hello}\n\nMerci. Votre carte cadeau UNICA est confirmée. Le fichier à imprimer part avec le message de livraison.`
      note = clean(card.message || '')
    } else if (kind === 'card') {
      eyebrow = 'Carte cadeau'
      title = 'Une carte cadeau pour vous'
      subject = `${prefix}UNICA — votre carte cadeau`
      intro = `${hello}\n\nVoici votre carte cadeau UNICA, en pièce jointe, prête à imprimer.`
      const parts = [clean(card.message || ''), clean(card.howToUse || '')].filter(Boolean)
      note = parts.join('\n\n')
    } else {
      eyebrow = 'Pour Marie'
      title = 'Nouvelle carte cadeau'
      subject = `${prefix}UNICA — carte cadeau`
      intro = 'Une carte cadeau est confirmée. Le code ne change pas si l’envoi est à refaire.'
    }

    const html = unicaMailHtml({
      eyebrow,
      title,
      intro,
      rows,
      tone,
      note: note || undefined,
      signature: kind === 'staff' ? undefined : 'À très bientôt,\nMarie',
      social,
    })
    const text = [intro, ...rows.map((row) => `${row.label} : ${row.value}`), note, kind === 'staff' ? '' : 'À très bientôt,\nMarie']
      .filter(Boolean)
      .join('\n\n')

    const result = await postResend({
      key,
      from,
      to,
      subject,
      text,
      html,
      replyTo: kind === 'staff' && !redirect ? clean(card.buyerEmail || '') || undefined : undefined,
      attachments: kind === 'card' && pdf ? [{ filename: pdfFilename(card.theme, card.code), content: pdf }] : undefined,
    })

    deliveries.push({
      sentAt: now,
      recipient: to,
      kind,
      status: result.sent ? 'sent' : 'failed',
      resendId: result.id,
      detail: result.sent ? 'Envoyé.' : result.reason,
    })
  }

  return deliveries
}

/** Ajoute les essais sans retirer les précédents et sans toucher au code. */
export const appendGiftCardDeliveries = (previous: GiftCardDelivery[] | null | undefined, next: GiftCardDelivery[]) => [
  ...(previous ?? []),
  ...next,
]
