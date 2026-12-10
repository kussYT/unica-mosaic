'use client'

import { useField } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

const eurosText = (cents: unknown) =>
  typeof cents === 'number' && Number.isFinite(cents) ? String(cents / 100).replace('.', ',') : ''

export function EurosField({ path, field }: { path: string; field?: { label?: unknown } }) {
  const { value, setValue } = useField<number | null>({ path })
  const [text, setText] = useState(() => eurosText(value))
  const label = typeof field?.label === 'string' ? field.label : 'Montant'

  useEffect(() => {
    setText(eurosText(value))
  }, [value])

  return (
    <div className="field-type number">
      <label className="field-label" htmlFor={`euros-${path}`}>{label}</label>
      <input
        id={`euros-${path}`}
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          const trimmed = next.trim().replace(',', '.')
          if (trimmed === '') {
            setValue(null)
            return
          }
          const euros = Number(trimmed)
          if (!Number.isFinite(euros) || euros < 0) return
          setValue(Math.round(euros * 100))
        }}
      />
      <p className="field-description">En euros. Saisir 45 pour 45 €.</p>
    </div>
  )
}

export function EurosReadOnly({ path, field }: { path: string; field?: { label?: unknown } }) {
  const { value } = useField<number | null>({ path })
  const label = typeof field?.label === 'string' ? field.label : 'Montant'
  const shown = typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value / 100)
    : '—'
  return (
    <div className="field-type number">
      <p className="field-label">{label}</p>
      <p>{shown}</p>
    </div>
  )
}

export function EurosCell({ cellData }: { cellData?: number | null }) {
  const cents = typeof cellData === 'number' && Number.isFinite(cellData) ? cellData : 0
  return <span>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100)}</span>
}
