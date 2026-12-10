'use client'

import { useState } from 'react'

import { updateClientPayment } from './client-money-action'

const euros = (cents: number | null | undefined) =>
  typeof cents === 'number' ? String(cents / 100).replace('.', ',') : '0'

export function ClientPaymentForm({ id, paidCents, balanceCents }: {
  id: number
  paidCents?: number | null
  balanceCents?: number | null
}) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <form
      className="unica-store-row"
      onSubmit={async (event) => {
        event.preventDefault()
        if (pending) return
        setPending(true)
        setMessage('')
        const result = await updateClientPayment(id, new FormData(event.currentTarget))
        setMessage(result)
        setPending(false)
      }}
    >
      <label>Déjà payé, en euros
        <input name="paid" inputMode="decimal" defaultValue={euros(paidCents)} required />
      </label>
      <label>Reste à payer, en euros
        <input name="balance" inputMode="decimal" defaultValue={euros(balanceCents)} required />
      </label>
      <button className="unica-store-submit" type="submit" disabled={pending}>
        {pending ? 'Enregistrement…' : 'Enregistrer les montants'}
      </button>
      {message ? <p>{message}</p> : null}
    </form>
  )
}
