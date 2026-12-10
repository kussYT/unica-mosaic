'use client'

import { useActionState, useState } from 'react'

import { addCalendarEvent, addWorkshopDate, type DayResult } from './calendar-day-actions'

const idle: DayResult = {}

export function DayAdd({ day, workshops }: {
  day: string
  workshops: { id: number; title: string }[]
}) {
  const [kind, setKind] = useState<'atelier' | 'evenement' | null>(null)
  const [dateState, dateAction, datePending] = useActionState(addWorkshopDate, idle)
  const [eventState, eventAction, eventPending] = useActionState(addCalendarEvent, idle)

  return (
    <div className="marie-day-add">
      <p className="marie-day-add-choices">
        <button type="button" onClick={() => setKind('atelier')}>Ajouter une date d’atelier</button>
        <button type="button" onClick={() => setKind('evenement')}>Ajouter un événement</button>
      </p>
      {kind === 'atelier' && (
        <form action={dateAction}>
          <input type="hidden" name="day" value={day} />
          <label>Atelier
            <select name="workshop" required defaultValue="">
              <option value="" disabled>Choisir</option>
              {workshops.map((workshop) => (
                <option key={workshop.id} value={workshop.id}>{workshop.title}</option>
              ))}
            </select>
          </label>
          <label>Début<input name="start" type="time" required defaultValue="14:00" /></label>
          <label>Fin<input name="end" type="time" required defaultValue="17:00" /></label>
          <label>Places<input name="capacity" type="number" min={1} required defaultValue={8} /></label>
          <label>Lieu<input name="place" type="text" /></label>
          <label className="marie-day-check"><input name="listed" type="checkbox" defaultChecked /> Afficher sur le site</label>
          <button type="submit" disabled={datePending || workshops.length === 0}>Enregistrer la date</button>
          {workshops.length === 0 ? <p>Publiez d’abord un atelier pour pouvoir poser une date.</p> : null}
          {dateState.error ? <p>{dateState.error}</p> : null}
          {dateState.success ? <p>{dateState.success}</p> : null}
        </form>
      )}
      {kind === 'evenement' && (
        <form action={eventAction}>
          <input type="hidden" name="day" value={day} />
          <label>Nom<input name="title" type="text" required placeholder="Marché de Noël" /></label>
          <label>Début<input name="start" type="time" required defaultValue="10:00" /></label>
          <label>Fin<input name="end" type="time" /></label>
          <label>Lieu<input name="place" type="text" /></label>
          <label>Note<textarea name="note" rows={2} /></label>
          <button type="submit" disabled={eventPending}>Enregistrer l’événement</button>
          {eventState.error ? <p>{eventState.error}</p> : null}
          {eventState.success ? <p>{eventState.success}</p> : null}
        </form>
      )}
    </div>
  )
}
