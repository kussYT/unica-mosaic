/**
 * Cinq PDF fictifs pour juger l’alignement. Aucun envoi, aucune écriture en base.
 * La date du 15 juin 2027 ne sert qu’à ces aperçus.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildGiftCardPdf, type GiftCardPdfInput } from '../src/lib/gift-card-pdf'

const outDir = path.resolve(fileURLToPath(new URL('../../.qa/gift-preview/', import.meta.url)))
mkdirSync(outDir, { recursive: true })

const expiresOn = '15 juin 2027'

const cases: Array<{ name: string; input: GiftCardPdfInput }> = [
  {
    name: '01-kids-pixel',
    input: {
      theme: 'kids',
      fromName: 'Marius',
      recipientName: 'Camille',
      offer: 'PIXEL KIDS',
      expiresOn,
      code: 'TEST-KIDS',
    },
  },
  {
    name: '02-adultes-recolle',
    input: {
      theme: 'adults',
      fromName: 'Marius',
      recipientName: 'Camille',
      offer: 'Recolle-toi meuf',
      expiresOn,
      code: 'TEST-ADULTES',
    },
  },
  {
    name: '03-montant',
    input: {
      theme: 'adults',
      fromName: 'Marius',
      recipientName: 'Camille',
      offer: '80 €',
      expiresOn,
      code: 'TEST-MONTANT',
    },
  },
  {
    name: '04-nom-long',
    input: {
      theme: 'kids',
      fromName: 'Marius',
      recipientName: 'Marie-Christophe Delvalée-Beaumont',
      offer: 'PIXEL KIDS',
      expiresOn,
      code: 'TEST-LONG',
    },
  },
  {
    name: '05-message',
    input: {
      theme: 'adults',
      fromName: 'Marius',
      recipientName: 'Camille',
      offer: 'Recolle-toi meuf',
      expiresOn,
      code: 'TEST-MESSAGE',
    },
  },
  {
    name: '06-code-long',
    input: {
      theme: 'kids',
      fromName: 'Marius',
      recipientName: 'Camille',
      offer: 'PIXEL KIDS',
      expiresOn,
      code: 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345',
    },
  },
]

for (const item of cases) {
  const bytes = await buildGiftCardPdf(item.input)
  const file = path.join(outDir, `${item.name}.pdf`)
  writeFileSync(file, bytes)
  console.log(item.name, bytes.length)
}
