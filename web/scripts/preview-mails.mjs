import { readFile } from 'node:fs/promises'
import { unicaMailHtml } from '../src/lib/mail-html.ts'

const samples = [
  unicaMailHtml({
    eyebrow: 'Votre réservation',
    title: 'Votre place est confirmée',
    intro: 'Bonjour,\n\nVotre paiement est confirmé. Voici le récapitulatif de votre atelier.',
    tone: 'pink',
    rows: [
      { label: 'Atelier', value: 'Atelier d’essai' },
      { label: 'Date et horaires', value: 'samedi 14 février 2026, 14:00 – 17:00' },
      { label: 'Lieu', value: 'Atelier UNICA' },
      { label: 'Participants', value: '2' },
      { label: 'Montant payé', value: '70,00 €' },
      { label: 'Reste à payer', value: '0,00 €' },
      { label: 'Total', value: '70,00 €' },
    ],
  }),
  unicaMailHtml({
    eyebrow: 'Pour Marie',
    title: 'Réservation confirmée',
    intro: 'Nouvelle réservation d’atelier. Aperçu, aucun client n’est concerné.',
    tone: 'pink',
    rows: [
      { label: 'Référence', value: 'Aperçu' },
      { label: 'Prénom', value: 'Essai' },
      { label: 'Nom', value: 'Configuration' },
      { label: 'Atelier', value: 'Atelier d’essai' },
      { label: 'Date et horaires', value: 'samedi 14 février 2026, 14:00 – 17:00' },
      { label: 'Lieu', value: 'Atelier UNICA' },
      { label: 'Participants', value: '2' },
      { label: 'Montant payé', value: '40,00 €' },
      { label: 'Reste à payer', value: '30,00 €' },
      { label: 'E-mail', value: 'mariusfranck20@gmail.com' },
      { label: 'Téléphone', value: 'non renseigné' },
      { label: 'Paiement', value: 'Payé' },
    ],
  }),
  unicaMailHtml({
    eyebrow: 'Mosaic Kids',
    title: 'Votre kit est confirmé',
    intro: 'Votre paiement est confirmé.',
    tone: 'pink',
    rows: [
      { label: 'Kit', value: 'Kit d’essai' },
      { label: 'Quantité', value: '1' },
      { label: 'Montant payé', value: '0,00 €' },
    ],
    note: 'Aucun montant de livraison n’est ajouté. Aperçu, aucune commande n’a été créée.',
  }),
  unicaMailHtml({
    eyebrow: 'Pour Marie',
    title: 'Demande de cours',
    intro: 'Je souhaite rejoindre un cours de mosaïque pour un projet personnel.',
    tone: 'plum',
    rows: [
      { label: 'Prénom', value: 'Essai' },
      { label: 'E-mail', value: 'mariusfranck20@gmail.com' },
      { label: 'Session', value: 'Février' },
    ],
  }),
]

const subjects = [
  '[Aperçu] UNICA — confirmation de votre réservation',
  '[Aperçu] UNICA — notification Marie',
  '[Aperçu] UNICA — commande de kit',
  '[Aperçu] UNICA — demande de cours',
]

const vals = {}
const text = await readFile('/etc/unica-mosaic.env', 'utf8')
for (const line of text.split('\n')) {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue
  const index = trimmed.indexOf('=')
  vals[trimmed.slice(0, index)] = trimmed.slice(index + 1).trim()
}
const key = vals.RESEND_API_KEY
const from = vals.BOOKING_FROM_EMAIL
for (let index = 0; index < samples.length; index += 1) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'unica-mosaic' },
    body: JSON.stringify({
      from,
      to: ['mariusfranck20@gmail.com'],
      subject: subjects[index],
      text: 'Aperçu HTML UNICA. Aucune réservation et aucun paiement.',
      html: samples[index],
    }),
  })
  const body = await response.json().catch(() => ({}))
  console.log(subjects[index], response.status, body.id || body.message || '')
}
