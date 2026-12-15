import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { loadSocialLinks, unicaMailHtml, type MailRow } from '@/lib/mail-html'
import { buildGiftCardPdf, giftCardExpiryLabel, giftCardOfferLabel, giftEuros } from '@/lib/gift-card-pdf'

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
  /** Montant encaissé. Absent du message au bénéficiaire quand la carte couvre un atelier. */
  paidCents?: number | null
  workshopSlug?: string | null
  reserveUrl?: string | null
  /** buyer : l’acheteur reçoit la carte. recipient : elle part au bénéficiaire. */
  handTo?: 'buyer' | 'recipient' | null
  reference?: string | null
  purchasedAt?: string | null
  cardId?: number | string | null
  /** Libellé déjà en français. Les mots techniques sont écartés. */
  paymentLabel?: string | null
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
  attachments?: { filename: string; content: Buffer; contentId?: string }[]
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
                  ...(file.contentId ? { content_id: file.contentId } : {}),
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

const themeLabel = (theme: 'kids' | 'adults') => (theme === 'adults' ? 'Adultes' : 'Kids')

const handToOf = (card: GiftCardMailCard): 'buyer' | 'recipient' => {
  if (card.handTo === 'buyer' || card.handTo === 'recipient') return card.handTo
  const buyer = clean(card.buyerEmail || '').toLowerCase()
  const dest = clean(card.deliveryEmail || '').toLowerCase()
  if (buyer && dest && buyer !== dest) return 'recipient'
  return 'buyer'
}

const reserveHref = (card: GiftCardMailCard) => {
  const explicit = clean(card.reserveUrl || '')
  if (/^https:\/\/unica-mosaic\.com\//.test(explicit)) return explicit
  const slug = clean(card.workshopSlug || '')
  if (card.kind === 'workshop' && slug) return `https://unica-mosaic.com/ateliers/${slug}/`
  return 'https://unica-mosaic.com/ateliers/'
}

const adminHref = (card: GiftCardMailCard) => {
  const id = card.cardId
  if (typeof id === 'number' || (typeof id === 'string' && id.trim())) {
    return `https://unica-mosaic.com/admin/collections/gift-cards/${encodeURIComponent(String(id).trim())}`
  }
  return 'https://unica-mosaic.com/admin'
}

const paymentWords = (value?: string | null) => {
  const raw = clean(value || '')
  const folded = raw.toLowerCase()
  if (!raw || folded === 'paid' || folded.includes('stripe') || folded.includes('resend')) return 'Paiement reçu'
  if (folded === 'pending' || folded === 'unpaid') return 'Paiement en attente'
  if (folded === 'refunded') return 'Remboursé'
  return raw
}

const publicReference = (value?: string | null) => {
  const ref = clean(value || '')
  if (!ref || /^(cs|pi)_(test|live)_/i.test(ref)) return ''
  return ref
}

const deliveryWords = (card: GiftCardMailCard, handTo: 'buyer' | 'recipient') => {
  if (handTo === 'buyer') return 'Vous la recevez pour l’offrir vous-même'
  return clean(card.deliveryEmail || '') || 'E-mail du bénéficiaire'
}

const paidLabel = (card: GiftCardMailCard) => {
  const cents = typeof card.paidCents === 'number' ? card.paidCents : card.amountCents
  if (typeof cents !== 'number' || cents < 1) return ''
  return giftEuros(cents)
}

const cardArt = {
  kids: new URL('../../assets/gift-cards/carte-cadeau-kids.webp', import.meta.url),
  adults: new URL('../../assets/gift-cards/carte-cadeau-adultes.webp', import.meta.url),
}

async function cardImage(theme: 'kids' | 'adults'): Promise<Buffer | null> {
  const file = fileURLToPath(cardArt[theme])
  if (!existsSync(file)) return null
  const { default: sharp } = await import('sharp')
  return sharp(file).resize({ width: 1040, withoutEnlargement: true }).png().toBuffer()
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
  const handTo = handToOf(card)
  const purchased = giftCardExpiryLabel(card.purchasedAt)
  const reference = publicReference(card.reference)
  const paid = paidLabel(card)
  const giver = clean(card.fromName)
  const beneficiary = clean(card.recipientName || '')
  const message = clean(card.message || '')

  const missing: string[] = []
  if (!key) missing.push('RESEND_API_KEY')
  if (!from) missing.push('BOOKING_FROM_EMAIL ou CONTACT_FROM_EMAIL')
  const configReason = missing.length ? `Configuration d’envoi incomplète : ${missing.join(', ')}.` : ''

  const wantsPdf = kinds.some((kind) => kind === 'card' || (kind === 'buyer' && handTo === 'buyer'))
  const pdf = wantsPdf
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
  const image = kinds.includes('card') ? await cardImage(card.theme).catch(() => null) : null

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

    const helloName = kind === 'card' ? beneficiary : clean(card.buyerName)
    const hello = helloName ? `Bonjour ${helloName},` : 'Bonjour,'
    let subject = ''
    let title = ''
    let eyebrow = ''
    let intro = ''
    let note = ''
    let quote = ''
    let action: { href: string; label: string } | undefined
    let figure: { src: string; alt: string } | undefined
    let rows: MailRow[] = []
    const attachments: { filename: string; content: Buffer; contentId?: string }[] = []

    if (kind === 'buyer') {
      eyebrow = 'Votre achat'
      title = 'Merci pour ce cadeau'
      subject = `${prefix}UNICA — votre carte cadeau est confirmée`
      intro = handTo === 'buyer'
        ? `${hello}\n\nVotre carte cadeau UNICA est confirmée. La carte à imprimer est jointe à ce message : vous la recevez pour l’offrir vous-même.`
        : `${hello}\n\nVotre carte cadeau UNICA est confirmée. Elle part vers la personne à qui vous l’offrez.`
      rows = rowsOf([
        ['Montant payé', paid],
        ['Carte', [themeLabel(card.theme), offerLabel].filter(Boolean).join(' · ')],
        ['Bénéficiaire', beneficiary],
        ['Date de validité', expiry],
        ['Livraison', deliveryWords(card, handTo)],
        ['Référence', reference],
        ['Code cadeau', card.code],
      ])
      if (handTo === 'buyer' && pdf) attachments.push({ filename: pdfFilename(card.theme, card.code), content: pdf })
    } else if (kind === 'card') {
      eyebrow = 'Carte cadeau'
      title = 'Une parenthèse créative vous attend !'
      subject = `${prefix}UNICA — une parenthèse créative vous attend`
      const giftSentence = giver
        ? `${giver} a choisi de vous offrir un moment de créativité à l’atelier UNICA.`
        : 'Un moment de créativité à l’atelier UNICA vous est offert.'
      const amountSentence = card.kind === 'amount' && offerLabel
        ? `Un montant de ${offerLabel} est à votre disposition pour choisir un atelier.`
        : ''
      intro = `${hello}\n\n${giftSentence} Préparez-vous à découvrir l’univers de la mosaïque, à jouer avec les couleurs et à créer quelque chose qui vous ressemble.${amountSentence ? `\n\n${amountSentence}` : ''}`
      quote = message
      rows = rowsOf([
        [card.kind === 'workshop' ? 'Atelier' : 'Montant disponible', offerLabel],
        ['Date de validité', expiry],
        ['Code cadeau', card.code],
        ['Lieu', place],
      ]).map((row) => (row.label === 'Code cadeau' ? { ...row, emphasis: true } : row))
      const extra = clean(card.howToUse || '')
      const instructions = 'Pour en profiter, saisissez ce code lors de la réservation en ligne, ou présentez-le à Marie à l’atelier.'
      note = extra && extra !== instructions ? `${instructions}\n\n${extra}` : instructions
      action = { href: reserveHref(card), label: 'Réserver mon atelier' }
      if (image) {
        figure = { src: 'cid:carte-cadeau', alt: 'Carte cadeau UNICA' }
        attachments.push({ filename: 'carte-cadeau.png', content: image, contentId: 'carte-cadeau' })
      }
      if (pdf) attachments.push({ filename: pdfFilename(card.theme, card.code), content: pdf })
    } else {
      eyebrow = 'Pour Marie'
      title = 'Nouvelle carte cadeau vendue'
      subject = `${prefix}UNICA — nouvelle carte cadeau vendue`
      intro = 'Une carte cadeau vient d’être vendue.'
      const buyerBits = [clean(card.buyerName), clean(card.buyerEmail || '')].filter(Boolean).join(' · ')
      rows = rowsOf([
        ['Montant encaissé', paid],
        ['Type', [themeLabel(card.theme), card.kind === 'workshop' ? 'Atelier' : 'Montant', offerLabel].filter(Boolean).join(' · ')],
        ['Acheteur', buyerBits],
        ['Bénéficiaire', beneficiary],
        ['Code cadeau', card.code],
        ['Date d’achat', purchased],
        ['Expiration', expiry],
        ['Paiement', paymentWords(card.paymentLabel)],
        ['Livraison', handTo === 'buyer' ? 'L’acheteur la reçoit pour l’offrir' : deliveryWords(card, 'recipient')],
      ]).map((row) => (row.label === 'Code cadeau' ? { ...row, emphasis: true } : row))
      action = { href: adminHref(card), label: 'Ouvrir la fiche' }
    }

    const html = unicaMailHtml({
      eyebrow,
      title,
      intro,
      rows,
      tone,
      note: note || undefined,
      quote: quote || undefined,
      figure,
      action,
      signature: kind === 'staff' ? undefined : 'À très bientôt,\nMarie',
      social,
    })
    const text = [intro, quote, ...rows.map((row) => `${row.label} : ${row.value}`), note, action ? `${action.label} : ${action.href}` : '', kind === 'staff' ? '' : 'À très bientôt,\nMarie']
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
      attachments: attachments.length ? attachments : undefined,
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
