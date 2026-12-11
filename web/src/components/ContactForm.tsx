'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'

import { ArrowDown, ArrowNorthEast } from './Icons'

const subjects = [
  'Création sur mesure',
  'Recolle-toi Meuf',
  'Pixel Kids',
  'Ma croix, mes couleurs',
  'Numéro de maison',
  'Atelier privé',
  'Anniversaire',
  'Team building',
  'Événement',
  'EVJF',
  'Autre envie',
]

export function ContactForm({ email, privateSend }: { email: string; privateSend: boolean }) {
  const search = useSearchParams()
  const requested = search.get('sujet') ?? search.get('atelier')
  const workshop = search.get('atelier')?.slice(0, 120)
  const startsAt = Date.parse(search.get('date') ?? '')
  const date = Number.isFinite(startsAt) ? new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short',
  }).format(startsAt) : null
  const requestedPlaces = Number(search.get('places'))
  const places = Number.isSafeInteger(requestedPlaces) && requestedPlaces > 0 ? ` ${requestedPlaces} ${requestedPlaces === 1 ? 'place' : 'places'}` : ''
  const bookingMessage = workshop ? `Je souhaite réserver${places} pour l’atelier « ${workshop} »${date ? ` le ${date}` : ''}.` : undefined
  const initialSubject = requested === 'Atelier en groupe' ? 'Atelier privé' : requested
  const [subject, setSubject] = useState(initialSubject && subjects.includes(initialSubject) ? initialSubject : subjects[0])
  useEffect(() => {
    if (initialSubject) setSubject(subjects.includes(initialSubject) ? initialSubject : 'Autre envie')
  }, [initialSubject])
  const [draft, setDraft] = useState('')
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const directSubjects = ['Atelier privé', 'Anniversaire', 'Team building', 'Événement', 'EVJF']
  const sendsDirectly = privateSend && directSubjects.includes(subject)

  return (
    <>
      <form
        id="contact-form"
        onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const details = subject === 'Atelier privé'
            ? [
                ['Date souhaitée', data.get('date')],
                ['Nombre de participants', data.get('effectif')],
                ['Lieu envisagé', data.get('lieu')],
              ].flatMap(([label, value]) => typeof value === 'string' && value.trim() ? [`${label} : ${value.trim()}`] : [])
            : []
          const text = [
            'Bonjour Marie,',
            `Je vous contacte pour : ${subject}.`,
            details.join('\n'),
            data.get('message'),
            [data.get('prenom'), data.get('email')].join('\n'),
          ].filter(Boolean).join('\n\n')
          setDraft(text)
          setReady(true)
          setStatus('')
          if (sendsDirectly) {
            setSending(true)
            try {
              const response = await fetch('/api/private-contact/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.fromEntries(data)),
              })
              let result: { sent?: unknown; error?: unknown } | null = null
              try {
                const parsed = await response.json()
                if (parsed && typeof parsed === 'object') result = parsed
              } catch {
                result = null
              }
              if (response.ok && result?.sent === true) {
                setReady(false)
                setStatus('Votre demande a été envoyée à l’atelier.')
              } else {
                const exposed = [400, 403, 413, 429, 502, 503].includes(response.status)
                const message = exposed && typeof result?.error === 'string' ? result.error : ''
                setStatus(message || 'L’envoi n’a pas abouti. Vous pouvez télécharger votre brouillon.')
              }
            } catch {
              setStatus('L’envoi n’a pas abouti. Vous pouvez télécharger votre brouillon.')
            } finally {
              setSending(false)
            }
            return
          }
          if (email) {
            window.location.href = `mailto:${email}?subject=${encodeURIComponent(`UNICA — ${String(data.get('sujet'))}`)}&body=${encodeURIComponent(text)}`
          }
        }}
      >
        <label>
          Votre prénom <input name="prenom" autoComplete="given-name" required maxLength={80} placeholder="Comment vous appelez-vous ?" />
        </label>
        <label>
          Votre adresse e-mail <input type="email" name="email" autoComplete="email" required maxLength={200} placeholder="vous@exemple.fr" />
        </label>
        <label>
          Votre envie{' '}
          <select name="sujet" id="sujet" value={subject} onChange={(event) => setSubject(event.target.value)}>
            {subjects.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        {directSubjects.includes(subject) && (
          <fieldset className="private-workshop-fields">
            <legend>Votre atelier privé</legend>
            <label>Date souhaitée <input type="date" name="date" /></label>
            <label>Nombre de participants <input type="number" name="effectif" min="1" step="1" /></label>
            <label>Lieu envisagé <input name="lieu" maxLength={160} placeholder="Ville ou lieu, si vous le connaissez" /></label>
          </fieldset>
        )}
        <label>
          Racontez-nous{' '}
          <textarea name="message" defaultValue={bookingMessage} rows={5} required minLength={10} maxLength={4000} placeholder="L’idée, les couleurs, l’occasion, la période souhaitée…" />
        </label>
        {sendsDirectly && <div hidden><label>Site web <input name="website" tabIndex={-1} autoComplete="off" /></label></div>}
        <button className="button" type="submit" disabled={sending}>
          {sending ? 'Envoi en cours…' : sendsDirectly ? 'Envoyer ma demande' : email ? 'Préparer mon e-mail' : 'Préparer ma demande'} <span aria-hidden="true"><ArrowNorthEast /></span>
        </button>
        <p className="form-privacy">{sendsDirectly ? 'Vos informations seront transmises à UNICA pour répondre à votre demande.' : 'Vos informations restent dans cette page et ne sont pas transmises automatiquement.'}</p>
      </form>
      <p id="draft-status" role="status">{status}</p>
      <div id="draft-result" hidden={!ready}>
        <h3>Votre demande est prête</h3>
        <p id="draft-explanation">Elle n’a pas été envoyée. Vous pouvez en conserver une copie.</p>
        <textarea id="draft-text" rows={8} readOnly aria-label="Votre demande préparée" value={draft} />
        <div className="draft-actions">
          <button
            type="button"
            className="button button-small"
            id="copy-draft"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft)
                setStatus('Le texte a été copié.')
              } catch {
                setStatus('Sélectionnez et copiez le texte, ou téléchargez votre demande.')
              }
            }}
          >
            Copier le texte
          </button>
          <button
            type="button"
            className="text-link"
            id="download-draft"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }))
              const link = document.createElement('a')
              link.href = url
              link.download = 'ma-demande-unica.txt'
              link.click()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
              setStatus('Votre demande a été téléchargée. Elle n’a pas été envoyée.')
            }}
          >
            Télécharger (.txt) <span aria-hidden="true"><ArrowDown /></span>
          </button>
        </div>
      </div>
    </>
  )
}
