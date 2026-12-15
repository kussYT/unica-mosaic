'use client'

import { useActionState } from 'react'

import { saveReservationEmail } from './reservation-email-action'

export function CompleteReservationEmail({ id }: { id: number | string }) {
  const [result, action, pending] = useActionState(saveReservationEmail, { error: '', success: undefined })
  return (
    <form action={action} className="marie-complete-email">
      <input type="hidden" name="reservation" value={String(id)} />
      <label>
        E-mail
        <input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="adresse@exemple.fr" />
      </label>
      <button type="submit" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer et envoyer'}</button>
      {result.success ? <span role="status">{result.success}</span> : null}
      {result.error ? <span role="alert">{result.error}</span> : null}
    </form>
  )
}
