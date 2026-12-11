'use client'

import { useMemo, useState } from 'react'

import { reservationLink } from '@/components/ActivityCard'
import { SiteLink } from '@/components/SiteLink'
import { parisDay, parisTime, formatEuros, type CalendarSession } from '@/lib/calendar'

const monthLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', month: 'long', year: 'numeric' })
const dayLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' })

export function CompactAgenda({ sessions, showDeposit = false }: { sessions: CalendarSession[]; showDeposit?: boolean }) {
  const [workshop, setWorkshop] = useState('tous')
  const [month, setMonth] = useState('tous')
  const workshops = useMemo(
    () => [...new Set(sessions.map((session) => session.workshopTitle))].sort((a, b) => a.localeCompare(b, 'fr')),
    [sessions],
  )
  const months = useMemo(() => {
    const keys = new Map<string, string>()
    for (const session of sessions) {
      const day = parisDay(session.startsAt)
      const key = `${day.year}-${String(day.month).padStart(2, '0')}`
      if (!keys.has(key)) keys.set(key, monthLabel.format(new Date(session.startsAt)))
    }
    return [...keys.entries()]
  }, [sessions])
  const visible = sessions.filter((session) => {
    if (workshop !== 'tous' && session.workshopTitle !== workshop) return false
    if (month !== 'tous') {
      const day = parisDay(session.startsAt)
      if (`${day.year}-${String(day.month).padStart(2, '0')}` !== month) return false
    }
    return true
  })

  return (
    <section className="section wrap agenda agenda-compact" id="agenda" aria-label="Prochaines sessions">
      <div className="section-heading">
        <div>
          <p className="eyebrow">LES PROCHAINES DATES</p>
          <h2>L’agenda, <em>plus simplement</em></h2>
        </div>
      </div>
      <div className="agenda-filters">
        <label>
          Atelier
          <select value={workshop} onChange={(event) => setWorkshop(event.target.value)}>
            <option value="tous">Tous les ateliers</option>
            {workshops.map((title) => <option key={title} value={title}>{title}</option>)}
          </select>
        </label>
        <label>
          Mois
          <select value={month} onChange={(event) => setMonth(event.target.value)}>
            <option value="tous">Tous les mois</option>
            {months.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {visible.length === 0 ? (
        <p className="quiet-note">Aucune date ne correspond à ce filtre.</p>
      ) : (
        <ol className="agenda-rows">
          {visible.map((session) => {
            const reserve = reservationLink(session)
            return (
              <li key={session.id}>
                <time dateTime={session.startsAt}>{dayLabel.format(new Date(session.startsAt))}</time>
                <strong>{session.workshopTitle}</strong>
                <span>
                  {parisTime(session.startsAt)} – {parisTime(session.endsAt)}
                  {session.priceCents != null ? ` · ${formatEuros(session.priceCents)}` : ''}
                  {showDeposit && session.depositCents ? ` · acompte ${formatEuros(session.depositCents)}` : ''}
                </span>
                {reserve ? <SiteLink href={reserve.href}>{reserve.label}</SiteLink> : <span>Complet</span>}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
