'use client'

import { useState } from 'react'

export function CollectOnSiteButton({ id }: { id?: number | string | null }) {
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (id == null) return null

  const onClick = async () => {
    setPending(true)
    setMessage(null)
    try {
      const response = await fetch(`/api/reservations/encaissement-sur-place/${encodeURIComponent(String(id))}`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      })
      const body = (await response.json().catch(() => null)) as { message?: string } | null
      setMessage(body?.message || 'L’encaissement n’a pas pu être enregistré.')
    } catch {
      setMessage('L’encaissement n’a pas pu être enregistré.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span className="marie-resend-email">
      <button type="button" className="marie-inline-action" onClick={onClick} disabled={pending}>
        {pending ? 'Enregistrement…' : 'Confirmer l’encaissement sur place'}
      </button>
      {message ? <span className="marie-resend-email-result" role="status">{message}</span> : null}
    </span>
  )
}
