'use client'

import { useDocumentInfo, useField } from '@payloadcms/ui'
import { useState } from 'react'

import { sessionClosure, sessionClosureLabel, type SessionClosure } from '@/lib/session-closure-label'

import { closeSessionAction, type CloseSessionResult } from './close-session-action'
import styles from './registrants-calendar.module.css'

export function CloseSessionControl({
  sessionId,
  kind,
  remainingSeats,
  onApplied,
}: {
  sessionId: number
  kind: SessionClosure
  remainingSeats: number | null
  onApplied?: (closed: boolean) => void
}) {
  const [result, setResult] = useState<CloseSessionResult>({})
  const [pending, setPending] = useState(false)
  if (kind === 'cancelled') {
    return <p className={styles.closureNote}>Annulée</p>
  }

  const closing = kind !== 'manual'
  const label = closing ? 'Fermer la séance' : 'Rouvrir la séance'
  const note = kind === 'manual' && remainingSeats === 0
    ? 'Fermée à la main. Il ne reste plus de place : elle ne peut pas être rouverte.'
    : kind === 'automatic'
      ? 'Toutes les places sont prises. Fermer la séance la garde fermée même si une place se libère.'
      : kind === 'manual'
        ? 'Fermée à la main. Une place libérée ne la rouvre pas.'
        : 'Ouverte aux réservations.'

  const onClick = async () => {
    setPending(true)
    const data = new FormData()
    data.set('sessionId', String(sessionId))
    data.set('closed', closing ? '1' : '0')
    const next = await closeSessionAction({}, data)
    setResult(next)
    setPending(false)
    if (next.success) onApplied?.(closing)
  }

  return (
    <div className={styles.closure}>
      <p className={styles.closureStatus}>{sessionClosureLabel[kind]}</p>
      <p className={styles.closureNote}>{note}</p>
      {kind === 'manual' && remainingSeats === 0 ? null : (
        <button type="button" onClick={onClick} disabled={pending}>
          {pending ? 'Enregistrement…' : label}
        </button>
      )}
      <div aria-live="polite">
        {result.error ? <p className={styles.cancelError} role="alert">{result.error}</p> : null}
        {result.success ? <p className={styles.cancelSuccess}>{result.success}</p> : null}
      </div>
    </div>
  )
}

export function CloseSession() {
  const { id } = useDocumentInfo()
  const stateField = useField<string>({ path: 'state' })
  const manualField = useField<boolean>({ path: 'manualFull' })
  const remainingField = useField<number | null>({ path: 'remainingSeats' })
  const numericId = typeof id === 'number' ? id : typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : null
  const kind = sessionClosure({
    state: stateField.value,
    manualFull: manualField.value,
    remainingSeats: remainingField.value,
  })

  if (numericId == null) {
    return <p className={styles.closureNote}>Enregistrez la date, puis vous pourrez la fermer.</p>
  }

  return (
    <CloseSessionControl
      sessionId={numericId}
      kind={kind}
      remainingSeats={typeof remainingField.value === 'number' ? remainingField.value : null}
      onApplied={(closed) => {
        manualField.setValue(closed)
        stateField.setValue(closed ? 'full' : 'scheduled')
      }}
    />
  )
}

export function SessionFlagKeeper({ path }: { path: string }) {
  useField({ path })
  return null
}

export function ClosureCell({ rowData }: { rowData?: { state?: string | null; manualFull?: boolean | null; remainingSeats?: number | null } }) {
  const kind = sessionClosure({
    state: rowData?.state,
    manualFull: rowData?.manualFull,
    remainingSeats: rowData?.remainingSeats,
  })
  return <span>{sessionClosureLabel[kind]}</span>
}
