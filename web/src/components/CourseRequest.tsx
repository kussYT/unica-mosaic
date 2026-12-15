'use client'

import { useState } from 'react'

import { ArrowNorthEast } from './Icons'

export function CourseRequest({ sessions }: { sessions: string[] }) {
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const data = new FormData(form)
        setSending(true)
        setStatus('')
        setSent(false)
        try {
          const response = await fetch('/api/private-contact/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prenom: data.get('prenom'),
              email: data.get('email'),
              sujet: 'Cours de mosaïque',
              session: data.get('session'),
              message: data.get('message'),
              website: data.get('website'),
            }),
          })
          const parsed = await response.json().catch(() => null)
          if (response.ok && parsed && typeof parsed === 'object' && parsed.sent === true) {
            setSent(true)
            setStatus('Votre demande est envoyée. Le règlement se fera sur place.')
            form.reset()
            return
          }
          const error = parsed && typeof parsed === 'object' && typeof parsed.error === 'string'
            ? parsed.error
            : 'L’envoi n’a pas abouti.'
          setStatus(error)
        } catch {
          setStatus('L’envoi n’a pas abouti.')
        } finally {
          setSending(false)
        }
      }}
    >
      <label>Votre prénom <input name="prenom" autoComplete="given-name" required maxLength={80} /></label>
      <label>Votre adresse e-mail <input type="email" name="email" autoComplete="email" required maxLength={200} /></label>
      {sessions.length > 0 ? (
        <label>Session souhaitée
          <select name="session" required defaultValue={sessions[0]}>
            {sessions.map((session) => <option key={session}>{session}</option>)}
          </select>
        </label>
      ) : null}
      <label>Votre projet
        <textarea name="message" required minLength={10} maxLength={4000} rows={5} placeholder="Le projet que vous voulez réaliser, votre rythme, une question." />
      </label>
      <div hidden><label>Site web <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <button className="button" type="submit" disabled={sending}>
        {sending ? 'Envoi en cours…' : 'Envoyer ma demande'} <span aria-hidden="true"><ArrowNorthEast /></span>
      </button>
      <p className="form-privacy">Demande envoyée à l’atelier. Aucun paiement en ligne. Le règlement se fait sur place.</p>
      <p role="status">{sent ? status : status}</p>
    </form>
  )
}
