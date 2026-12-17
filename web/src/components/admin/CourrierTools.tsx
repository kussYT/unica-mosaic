'use client'

import { useState } from 'react'

export function CourrierTools() {
  const [message, setMessage] = useState('')
  const [preview, setPreview] = useState('')
  const run = async (action: 'apercu' | 'essai' | 'defaut') => {
    setMessage('')
    const response = await fetch('/api/courriers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const body = (await response.json().catch(() => ({}))) as { message?: string; reservation?: { subject: string; text: string }; kit?: { subject: string; text: string } }
    if (action === 'apercu' && body.reservation && body.kit) {
      setPreview(`Objet : ${body.reservation.subject}\n\n${body.reservation.text}\n\n—\n\nObjet : ${body.kit.subject}\n\n${body.kit.text}`)
      return
    }
    setMessage(body.message || 'Action terminée.')
  }
  return (
    <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" onClick={() => run('apercu')}>Prévisualiser</button>
        <button type="button" onClick={() => run('essai')}>M’envoyer un essai</button>
        <button type="button" onClick={() => run('defaut')}>Rétablir les textes d’origine</button>
      </div>
      {message ? <p>{message}</p> : null}
      {preview ? <pre style={{ whiteSpace: 'pre-wrap' }}>{preview}</pre> : null}
    </div>
  )
}
