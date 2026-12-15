import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

import { formatEuros } from '@/lib/calendar'

/** Modèles officiels, une page 210 × 100 mm. On ne les redessine pas. */
const templates = {
  kids: new URL('../../assets/gift-cards/carte-cadeau-kids.pdf', import.meta.url),
  adults: new URL('../../assets/gift-cards/carte-cadeau-adultes.pdf', import.meta.url),
}

const thinFont = new URL('../../assets/fonts/Montserrat-Thin.ttf', import.meta.url)

/**
 * Repères lus dans les modèles (points PDF, origine en bas à gauche).
 * Les libellés « Offert par : » et « Date de validité : » sont déjà dessinés.
 * La valeur se place sur la même ligne, après les deux-points.
 * Le message et le mode d’emploi n’ont pas de zone : ils restent dans l’e-mail.
 */
const layout = {
  kids: {
    labelX: 228.564,
    fromX: 301,
    dateX: 337,
    fromY: 118.4131,
    dateY: 89.6131,
    extraY: [67.6, 51.6],
    maxX: 545,
    color: rgb(83 / 255, 8 / 255, 66 / 255),
  },
  adults: {
    labelX: 293.1811,
    fromX: 366,
    dateX: 402,
    fromY: 126.2183,
    dateY: 97.4183,
    extraY: [75.4, 59.4],
    maxX: 545,
    color: rgb(237 / 255, 46 / 255, 145 / 255),
  },
} as const

const size = 12

export type GiftCardPdfInput = {
  theme: 'kids' | 'adults'
  fromName: string
  recipientName?: string | null
  /** Atelier précis, ou libellé de montant déjà formaté. Vide si rien à imprimer. */
  offer?: string | null
  /** Date déjà formatée. Vide : la zone du modèle reste blanche. */
  expiresOn?: string | null
  code: string
}

const clean = (value: string) => value.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()

const asset = (url: URL) => readFileSync(fileURLToPath(url))

const fit = (font: PDFFont, text: string, maxWidth: number, startSize: number) => {
  let current = startSize
  while (current > 8 && font.widthOfTextAtSize(text, current) > maxWidth) current -= 0.5
  return current
}

const drawFitted = (page: PDFPage, font: PDFFont, text: string, x: number, y: number, maxX: number, color: ReturnType<typeof rgb>, startSize = size) => {
  const value = clean(text)
  if (!value) return
  const maxWidth = Math.max(40, maxX - x)
  const used = fit(font, value, maxWidth, startSize)
  page.drawText(value, { x, y, size: used, font, color })
}

export async function buildGiftCardPdf(input: GiftCardPdfInput): Promise<Uint8Array> {
  const theme = input.theme === 'adults' ? 'adults' : 'kids'
  const place = layout[theme]
  const pdf = await PDFDocument.load(asset(templates[theme]))
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(asset(thinFont), { subset: true })
  const page = pdf.getPages()[0]
  if (!page) throw new Error('Le modèle de carte cadeau n’a pas de page.')

  drawFitted(page, font, input.fromName, place.fromX, place.fromY, place.maxX, place.color)
  if (input.expiresOn) {
    drawFitted(page, font, input.expiresOn, place.dateX, place.dateY, place.maxX, place.color)
  }

  const recipient = clean(input.recipientName || '')
  const offer = clean(input.offer || '')
  const first = [recipient ? `Pour ${recipient}` : '', offer].filter(Boolean).join(' · ')
  const second = `Code ${clean(input.code)}`
  const lines = [first, second].filter(Boolean)
  lines.forEach((line, index) => {
    const y = place.extraY[index]
    if (y == null) return
    drawFitted(page, font, line, place.labelX, y, place.maxX, place.color)
  })

  return pdf.save({ useObjectStreams: false })
}

export const giftCardOfferLabel = (input: { kind: 'workshop' | 'amount'; workshopTitle?: string | null; amountCents?: number | null }) => {
  if (input.kind === 'workshop') return clean(input.workshopTitle || '')
  if (typeof input.amountCents === 'number' && input.amountCents > 0) return formatEuros(input.amountCents)
  return ''
}

/** Jour français, sans heure. Vide si la date n’est pas encore réglée. */
export const giftCardExpiryLabel = (iso?: string | null) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}
