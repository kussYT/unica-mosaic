'use client'

import { useActionState, useState } from 'react'

import { cancelRegistrationAction } from './cancel-registration-action'
import styles from './registrants-calendar.module.css'

type Result = { success?: string; error?: string }

export function CancelRegistration({
  reservationId,
  firstName,
  lastName,
  notice,
}: {
  reservationId: number
  firstName: string
  lastName: string
  notice: string
}) {
  const [open, setOpen] = useState(false)
  const [result, action, pending] = useActionState(cancelRegistrationAction, {} as Result)
  const name = `${firstName} ${lastName}`.trim()

  if (!open) {
    return (
      <div className={styles.cancel}>
        <button type="button" onClick={() => setOpen(true)}>
          Annuler l’inscription
          <span className={styles.sr}> de {name}</span>
        </button>
      </div>
    )
  }

  return (
    <form className={styles.cancel} action={action}>
      <input type="hidden" name="reservationId" value={String(reservationId)} />
      <p className={styles.cancelConfirm}>Confirmer l’annulation de l’inscription de {name} ? {notice}</p>
      <button type="submit" disabled={pending}>{pending ? 'Annulation…' : 'Confirmer l’annulation'}</button>
      <button type="button" onClick={() => setOpen(false)} disabled={pending}>Revenir</button>
      <div aria-live="polite">
        {result.error ? <p className={styles.cancelError} role="alert">{result.error}</p> : null}
        {result.success ? <p className={styles.cancelSuccess}>{result.success}</p> : null}
      </div>
    </form>
  )
}
