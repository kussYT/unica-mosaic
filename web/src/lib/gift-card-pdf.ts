import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'

import { formatEuros } from '@/lib/calendar'

/** Modèles officiels, une page 210 × 100 mm. On ne les redessine pas. */
const templates = {
  kids: new URL('../../assets/gift-cards/carte-cadeau-kids.pdf', import.meta.url),
  adults: new URL('../../assets/gift-cards/carte-cadeau-adultes.pdf', import.meta.url),
}

/** Instances statiques (graisse 600) des fichiers variables OFL de Google Fonts. */
const textFontFile = new URL('../../assets/fonts/Montserrat-SemiBold.ttf', import.meta.url)
const titleFontFile = new URL('../../assets/fonts/CormorantGaramond-SemiBold.ttf', import.meta.url)

const bordeaux = rgb(89 / 255, 0, 61 / 255)
const cream = rgb(244 / 255, 226 / 255, 218 / 255)

/**
 * Repères lus sur les PDF officiels (origine en haut, en points).
 * Les deux zones à remplir sont blanches : le texte ajouté est bordeaux,
 * jamais le rose des libellés Adultes, trop clair sur ce fond.
 * « Offert par : » et « Date de validité : » sont déjà imprimés.
 */
const layout = {
  kids: {
    fromX: 304,
    fromTop: 165.0519,
    dateX: 339,
    dateTop: 193.8519,
    valueRight: 548,
    hero: { x: 228.56, right: 548, top: 114, bottom: 149 },
    foot: { x: 228.56, right: 552, top: 206, bottom: 228 },
  },
  adults: {
    fromX: 368,
    fromTop: 157.2467,
    dateX: 404,
    dateTop: 186.0467,
    valueRight: 540,
    hero: { x: 293.18, right: 540, top: 102, bottom: 141 },
    foot: { x: 293.18, right: 532, top: 198, bottom: 217 },
  },
} as const

const titleMetrics = { asc: 0.924, desc: 0.287 }
const textMetrics = { asc: 0.968, desc: 0.251 }
const capHalf = 0.35

type Zone = { x: number; right: number; top: number; bottom: number }
type Metrics = { asc: number; desc: number }

export type GiftCardPdfInput = {
  theme: 'kids' | 'adults'
  fromName: string
  recipientName?: string | null
  /** Atelier précis, ou montant déjà formaté. Vide si rien à imprimer. */
  offer?: string | null
  /** Date déjà formatée. Vide : le libellé imprimé reste seul. */
  expiresOn?: string | null
  code: string
}

const clean = (value: string) => value.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()

const asset = (url: URL) => readFileSync(fileURLToPath(url))

const blockHeight = (size: number, lines: number, metrics: Metrics, leading = 1.08) => {
  if (lines < 1) return 0
  return metrics.asc * size + (lines - 1) * size * leading + metrics.desc * size
}

const wrapLines = (font: PDFFont, text: string, size: number, firstWidth: number, nextWidth: number) => {
  const words = text.split(' ').filter(Boolean)
  const lines: string[] = []
  let current = ''
  const widthOf = (lineIndex: number) => (lineIndex === 0 ? firstWidth : nextWidth)
  for (const word of words) {
    const limit = widthOf(lines.length)
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= limit) {
      current = candidate
      continue
    }
    if (current) lines.push(current)
    current = word
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

const linesFit = (font: PDFFont, lines: string[], size: number, firstWidth: number, nextWidth: number) =>
  lines.every((line, index) => font.widthOfTextAtSize(line, size) <= (index === 0 ? firstWidth : nextWidth) + 0.4)

const ellipsisTo = (font: PDFFont, text: string, size: number, maxWidth: number) => {
  const source = clean(text)
  if (!source) return ''
  if (font.widthOfTextAtSize(source, size) <= maxWidth) return source
  let value = source
  while (value.length > 1 && font.widthOfTextAtSize(`${value}…`, size) > maxWidth) value = value.slice(0, -1).trimEnd()
  return value ? `${value}…` : ''
}

const fitSingle = (font: PDFFont, text: string, maxWidth: number, start: number, min: number) => {
  const value = clean(text)
  let size = start
  while (size > min && font.widthOfTextAtSize(value, size) > maxWidth) size -= 0.25
  return { size, text: ellipsisTo(font, value, size, maxWidth) }
}

type Fitted = { size: number; lines: string[]; leading: number }

const fitBlock = (
  font: PDFFont,
  text: string,
  maxWidth: number,
  maxHeight: number,
  start: number,
  min: number,
  metrics: Metrics,
  maxLines = 2,
): Fitted => {
  const value = clean(text)
  const leading = 1.08
  let size = start
  while (size >= min) {
    const lines = wrapLines(font, value, size, maxWidth, maxWidth).slice(0, maxLines)
    const truncated = wrapLines(font, value, size, maxWidth, maxWidth).length > lines.length
    const shown = truncated ? [...lines.slice(0, -1), ellipsisTo(font, lines[lines.length - 1] || value, size, maxWidth)] : lines
    if (linesFit(font, shown, size, maxWidth, maxWidth) && blockHeight(size, shown.length, metrics, leading) <= maxHeight) {
      return { size, lines: shown.filter(Boolean), leading }
    }
    size -= 0.5
  }
  const fallback = ellipsisTo(font, value, min, maxWidth)
  return { size: min, lines: fallback ? [fallback] : [], leading }
}

const drawLines = (
  page: PDFPage,
  font: PDFFont,
  fitted: Fitted,
  x: number,
  firstBaselineTop: number,
  pageH: number,
  color: RGB,
  metrics: Metrics,
) => {
  fitted.lines.forEach((line, index) => {
    const top = firstBaselineTop + index * fitted.size * fitted.leading
    page.drawText(line, { x, y: pageH - top, size: fitted.size, font, color })
  })
}

export async function buildGiftCardPdf(input: GiftCardPdfInput): Promise<Uint8Array> {
  const theme = input.theme === 'adults' ? 'adults' : 'kids'
  const place = layout[theme]
  const pdf = await PDFDocument.load(asset(templates[theme]))
  pdf.registerFontkit(fontkit)
  const textFont = await pdf.embedFont(asset(textFontFile), { subset: true })
  // pdf-lib ne note la largeur que des glyphes du cmap. Cormorant active
  // « q.long » devant u (calt) : ce glyphe n’y est pas, le lecteur avance d’un cadratin
  // et « Mosaïque » se coupe. Le sous-ensemble, lui, troue les contours. On embarque
  // le fichier entier, sans alternates contextuelles ni ligatures.
  const titleFont = await pdf.embedFont(asset(titleFontFile), {
    subset: false,
    features: { calt: false, liga: false, dlig: false, hlig: false },
  })
  const page = pdf.getPages()[0]
  if (!page) throw new Error('Le modèle de carte cadeau n’a pas de page.')
  const pageH = page.getHeight()

  const fromName = clean(input.fromName)
  if (fromName) {
    const fitted = fitSingle(textFont, fromName, place.valueRight - place.fromX, 12, 8)
    if (fitted.text) page.drawText(fitted.text, { x: place.fromX, y: pageH - place.fromTop, size: fitted.size, font: textFont, color: bordeaux })
  }
  const expiresOn = clean(input.expiresOn || '')
  if (expiresOn) {
    const fitted = fitSingle(textFont, expiresOn, place.valueRight - place.dateX, 12, 8)
    if (fitted.text) page.drawText(fitted.text, { x: place.dateX, y: pageH - place.dateTop, size: fitted.size, font: textFont, color: bordeaux })
  }

  drawHero(page, titleFont, textFont, place.hero, clean(input.recipientName || ''), clean(input.offer || ''), pageH)
  drawCode(page, textFont, place.foot, clean(input.code), pageH)

  return pdf.save({ useObjectStreams: false })
}

const drawHero = (
  page: PDFPage,
  titleFont: PDFFont,
  textFont: PDFFont,
  zone: Zone,
  recipient: string,
  offer: string,
  pageH: number,
) => {
  if (!recipient && !offer) return
  const width = zone.right - zone.x
  const maxH = zone.bottom - zone.top
  const row = sideBySide(titleFont, textFont, recipient, offer, width, maxH)
  if (row) {
    const height = blockHeight(row.size, 1, titleMetrics)
    const baseline = zone.top + (maxH - height) / 2 + titleMetrics.asc * row.size
    if (recipient) {
      page.drawText('Pour', { x: zone.x, y: pageH - baseline, size: row.kicker, font: textFont, color: bordeaux })
      page.drawText(row.name, { x: zone.x + row.kickerWidth, y: pageH - baseline, size: row.size, font: titleFont, color: bordeaux })
    }
    if (offer) {
      const offerWidth = titleFont.widthOfTextAtSize(offer, row.offerSize)
      page.drawText(offer, { x: zone.right - offerWidth, y: pageH - baseline, size: row.offerSize, font: titleFont, color: bordeaux })
    }
    return
  }

  let chosen: { name: Fitted | null; offer: Fitted | null; kicker: number; kickerGap: number } | null = null
  for (let nameSize = 16; nameSize >= 11 && !chosen; nameSize -= 0.5) {
    const offerStart = recipient ? Math.min(14, nameSize) : 16
    for (let offerSize = offerStart; offerSize >= 12; offerSize -= 0.5) {
      const kicker = recipient ? Math.min(12, Math.max(10, nameSize * 0.72)) : 0
      const kickerGap = recipient ? 6 : 0
      const kickerWidth = recipient ? textFont.widthOfTextAtSize('Pour', kicker) + kickerGap : 0
      const name = recipient ? tryFit(titleFont, recipient, nameSize, width - kickerWidth, 2) : null
      if (recipient && !name?.lines.length) continue
      const offerFit = offer ? tryFit(titleFont, offer, offerSize, width, 2) : null
      if (offer && !offerFit?.lines.length) continue
      const nameH = name ? blockHeight(name.size, name.lines.length, titleMetrics, name.leading) : 0
      const offerH = offerFit ? blockHeight(offerFit.size, offerFit.lines.length, titleMetrics, offerFit.leading) : 0
      const gap = nameH && offerH ? 3 : 0
      if (nameH + offerH + gap <= maxH) {
        chosen = { name, offer: offerFit, kicker, kickerGap }
        break
      }
    }
  }
  if (!chosen) {
    const kicker = recipient ? 10 : 0
    const kickerWidth = recipient ? textFont.widthOfTextAtSize('Pour', kicker) + 6 : 0
    chosen = {
      name: recipient ? fitBlock(titleFont, recipient, Math.max(40, width - kickerWidth), maxH * 0.6, 12, 10, titleMetrics, 2) : null,
      offer: offer ? fitBlock(titleFont, offer, width, maxH * 0.4, 12, 9, titleMetrics, 2) : null,
      kicker,
      kickerGap: recipient ? 6 : 0,
    }
  }

  const nameH = chosen.name?.lines.length ? blockHeight(chosen.name.size, chosen.name.lines.length, titleMetrics, chosen.name.leading) : 0
  const offerH = chosen.offer?.lines.length ? blockHeight(chosen.offer.size, chosen.offer.lines.length, titleMetrics, chosen.offer.leading) : 0
  const gap = nameH && offerH ? 3 : 0
  const cursor = zone.top + Math.max(0, (maxH - (nameH + gap + offerH)) / 2)
  if (chosen.name?.lines.length) {
    const baseline = cursor + titleMetrics.asc * chosen.name.size
    const nameX = zone.x + (recipient ? textFont.widthOfTextAtSize('Pour', chosen.kicker) + chosen.kickerGap : 0)
    if (recipient) page.drawText('Pour', { x: zone.x, y: pageH - baseline, size: chosen.kicker, font: textFont, color: bordeaux })
    drawLines(page, titleFont, chosen.name, nameX, baseline, pageH, bordeaux, titleMetrics)
  }
  if (chosen.offer?.lines.length) {
    const baseline = cursor + nameH + gap + titleMetrics.asc * chosen.offer.size
    drawLines(page, titleFont, chosen.offer, zone.x, baseline, pageH, bordeaux, titleMetrics)
  }
}

type SideRow = { size: number; offerSize: number; kicker: number; kickerWidth: number; name: string }

const sideBySide = (
  titleFont: PDFFont,
  textFont: PDFFont,
  recipient: string,
  offer: string,
  width: number,
  maxH: number,
): SideRow | null => {
  if (!recipient || !offer) return null
  if (recipient.includes(' ') && titleFont.widthOfTextAtSize(recipient, 13) > width * 0.62) return null
  for (let size = 17; size >= 13; size -= 0.5) {
    const offerSize = Math.min(size, 15)
    const kicker = Math.min(12, Math.max(10, size * 0.72))
    const kickerWidth = textFont.widthOfTextAtSize('Pour', kicker) + 7
    const nameWidth = titleFont.widthOfTextAtSize(recipient, size)
    const offerWidth = titleFont.widthOfTextAtSize(offer, offerSize)
    if (kickerWidth + nameWidth + 18 + offerWidth > width) continue
    if (blockHeight(Math.max(size, offerSize), 1, titleMetrics) > maxH) continue
    return { size, offerSize, kicker, kickerWidth, name: recipient }
  }
  return null
}

const tryFit = (font: PDFFont, text: string, size: number, maxWidth: number, maxLines: number): Fitted | null => {
  const lines = wrapLines(font, text, size, maxWidth, maxWidth)
  if (!lines.length || lines.length > maxLines) return null
  if (!linesFit(font, lines, size, maxWidth, maxWidth)) return null
  return { size, lines, leading: 1.08 }
}

const drawCode = (page: PDFPage, font: PDFFont, zone: Zone, code: string, pageH: number) => {
  if (!code) return
  const maxW = zone.right - zone.x
  const boxH = zone.bottom - zone.top
  const caption = 'Code'
  let captionSize = 7.5
  let codeSize = 11
  let withCaption = true
  const measure = (size: number, captionOn: boolean) => {
    const codeW = font.widthOfTextAtSize(code, size)
    const captionW = captionOn ? font.widthOfTextAtSize(caption, captionSize) + 7 : 0
    return { codeW, captionW, inner: captionW + codeW }
  }
  let box = measure(codeSize, true)
  while (codeSize > 8 && box.inner + 16 > maxW) {
    codeSize -= 0.25
    box = measure(codeSize, withCaption)
  }
  if (box.inner + 16 > maxW) {
    withCaption = false
    codeSize = 11
    box = measure(codeSize, false)
    while (codeSize > 7.5 && box.inner + 14 > maxW) {
      codeSize -= 0.25
      box = measure(codeSize, false)
    }
  }
  const padX = 8
  const boxW = Math.min(maxW, Math.max(withCaption ? 96 : 78, box.inner + padX * 2))
  const boxY = pageH - zone.bottom
  page.drawRectangle({
    x: zone.x,
    y: boxY,
    width: boxW,
    height: boxH,
    color: cream,
    borderColor: bordeaux,
    borderWidth: 0.8,
  })
  const baseline = boxY + boxH / 2 - codeSize * capHalf
  let cursor = zone.x + Math.max(padX, (boxW - box.inner) / 2)
  if (withCaption) {
    const captionBaseline = baseline - (captionSize - codeSize) * capHalf
    page.drawText(caption, { x: cursor, y: captionBaseline, size: captionSize, font, color: bordeaux })
    cursor += box.captionW
  }
  page.drawText(code, { x: cursor, y: baseline, size: codeSize, font, color: bordeaux })
}

export const giftEuros = (cents: number) => {
  if (!Number.isFinite(cents) || cents <= 0) return ''
  const whole = cents / 100
  if (Number.isInteger(whole)) return `${whole} €`
  return formatEuros(cents).replace(/[\u202f\u00a0]/g, ' ')
}

export const giftCardOfferLabel = (input: { kind: 'workshop' | 'amount'; workshopTitle?: string | null; amountCents?: number | null }) => {
  if (input.kind === 'workshop') return clean(input.workshopTitle || '')
  if (typeof input.amountCents === 'number' && input.amountCents > 0) return giftEuros(input.amountCents)
  return ''
}

/** Jour français, sans heure. Vide si la date n’est pas encore réglée. */
export const giftCardExpiryLabel = (iso?: string | null) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}
