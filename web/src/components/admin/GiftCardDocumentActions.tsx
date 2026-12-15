'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useState } from 'react'

export function GiftCardDocumentActions() {
  const { id } = useDocumentInfo()
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (!id) return null

  const resend = async () => {
    setPending(true)
    setMessage(null)
    try {
      const response = await fetch(`/api/gift-cards/renvoi-pdf/${encodeURIComponent(String(id))}`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      })
      const body = (await response.json().catch(() => null)) as { message?: string } | null
      setMessage(body?.message || 'Le PDF n’a pas été renvoyé. Le code n’a pas changé.')
    } catch {
      setMessage('Le PDF n’a pas été renvoyé. Le code n’a pas changé.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="marie-resend-email">
      <a className="marie-inline-action" href={`/api/gift-cards/pdf/${encodeURIComponent(String(id))}`}>
        Télécharger le PDF
      </a>
      <button type="button" className="marie-inline-action" onClick={resend} disabled={pending}>
        {pending ? 'Envoi…' : 'Renvoyer le PDF'}
      </button>
      {message ? <span className="marie-resend-email-result" role="status">{message}</span> : null}
    </div>
  )
}
