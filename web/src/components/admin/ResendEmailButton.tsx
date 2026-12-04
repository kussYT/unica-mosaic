'use client'

import { useState } from 'react'

export function ResendEmailButton({
  id,
  collection,
}: {
  id: number | string
  collection: 'reservations' | 'orders'
}) {
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const onClick = async () => {
    setPending(true)
    setMessage(null)
    try {
      const response = await fetch(`/api/${collection}/renvoi-email/${encodeURIComponent(String(id))}`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      })
      const body = (await response.json().catch(() => null)) as { message?: string } | null
      setMessage(body?.message || 'Le renvoi n’a pas abouti. Aucun succès d’envoi n’est enregistré.')
    } catch {
      setMessage('Le renvoi n’a pas abouti. Aucun succès d’envoi n’est enregistré.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span className="marie-resend-email">
      <button type="button" className="marie-inline-action" onClick={onClick} disabled={pending}>
        {pending ? 'Renvoi en cours…' : 'Renvoyer l’e-mail'}
      </button>
      {message ? (
        <span className="marie-resend-email-result" role="status">
          {message}
        </span>
      ) : null}
    </span>
  )
}
