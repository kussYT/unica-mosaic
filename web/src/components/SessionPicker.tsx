'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { canBookSession, reservationLink } from '@/components/ActivityCard'
import { cardTones } from '@/lib/card-tones'
import {
  WEEKDAYS,
  buildMonth,
  dayAvailability,
  dayLabel,
  formatEuros,
  monthLabel,
  parisDay,
  parisDayKey,
  parisTime,
  seatsLabel,
  shiftMonth,
  type CalendarSession,
} from '@/lib/calendar'

const toneOf = (tone: string) => cardTones.find((item) => item.value === tone) ?? cardTones.find((item) => item.value === 'plum')!

const full = (session: CalendarSession) => session.state === 'full' || session.remainingSeats === 0

const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1)

export function SessionPicker({ sessions }: { sessions: CalendarSession[] }) {
  const upcoming = useMemo(
    () => sessions.filter((session) => session.state !== 'cancelled'),
    [sessions],
  )
  const initial = upcoming.find(canBookSession) ?? upcoming[0]
  const [selectedId, setSelectedId] = useState(initial?.id ?? '')
  const selected = upcoming.find((session) => session.id === selectedId) ?? initial
  const opening = selected ? parisDay(selected.startsAt) : parisDay(new Date().toISOString())
  const [cursor, setCursor] = useState({ year: opening.year, month: opening.month })
  const month = buildMonth(cursor.year, cursor.month)
  const byDay = useMemo(() => {
    const groups = new Map<string, CalendarSession[]>()
    for (const session of upcoming) {
      const key = parisDayKey(session.startsAt)
      const day = parisDay(session.startsAt)
      if (day.year !== cursor.year || day.month !== cursor.month) continue
      groups.set(key, [...(groups.get(key) ?? []), session])
    }
    return groups
  }, [upcoming, cursor.year, cursor.month])
  const selectedDay = selected ? upcoming.filter((session) => parisDayKey(session.startsAt) === parisDayKey(selected.startsAt)) : []
  const colors = toneOf(selected?.tone || 'plum')

  if (!selected) {
    return (
      <section className="section wrap session-picker" id="agenda" aria-label="Choisir une date">
        <div className="section-heading">
          <div>
            <p className="eyebrow">LES PROCHAINES DATES</p>
            <h2>Choisir une date</h2>
          </div>
        </div>
        <p className="quiet-note">Aucune session n’est programmée pour le moment. Les dates confirmées apparaîtront ici.</p>
      </section>
    )
  }

  const reserve = reservationLink(selected)
  const bookable = canBookSession(selected)
  const soldOut = full(selected)

  return (
    <section className="section wrap session-picker" id="agenda" aria-label="Choisir une date" style={{ '--day-bg': colors.bg, '--day-fg': colors.fg } as CSSProperties}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">LES PROCHAINES DATES</p>
          <h2>Choisir une date</h2>
        </div>
      </div>
      <div className="session-layout">
        <div className="session-calendar">
          <div className="session-month">
            <h3>{monthLabel(cursor.year, cursor.month)}</h3>
            <div className="session-nav">
              <button type="button" aria-label="Mois précédent" onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, -1))}>←</button>
              <button type="button" aria-label="Mois suivant" onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, 1))}>→</button>
            </div>
          </div>
          <div className="session-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="session-days" role="grid" aria-label={monthLabel(cursor.year, cursor.month)}>
            {Array.from({ length: month.lead }, (_, index) => <span key={`lead-${index}`} />)}
            {Array.from({ length: month.days }, (_, index) => {
              const day = index + 1
              const key = `${cursor.year}-${String(cursor.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const daySessions = byDay.get(key) ?? []
              if (daySessions.length === 0) {
                return <span key={key} className="session-day is-empty">{day}</span>
              }
              const availability = dayAvailability(daySessions)
              const lead = daySessions.find(canBookSession) ?? daySessions[0]
              const paint = toneOf(lead.tone)
              const pressed = selected ? parisDayKey(selected.startsAt) === key : false
              return (
                <button
                  key={key}
                  type="button"
                  className={`session-day${availability === 'full' ? ' is-full' : ' is-open'}${pressed ? ' is-selected' : ''}`}
                  style={{ '--day-bg': paint.bg, '--day-fg': paint.fg } as CSSProperties}
                  aria-pressed={pressed}
                  aria-label={`${capitalize(dayLabel(cursor.year, cursor.month, day))}${availability === 'full' ? ', complet' : ''}`}
                  onClick={() => setSelectedId(lead.id)}
                >
                  <b>{day}</b>
                  {availability === 'full' ? <small>Complet</small> : null}
                </button>
              )
            })}
          </div>
        </div>
        <article className={`session-card${soldOut ? ' is-full' : ''}`}>
          {soldOut ? <p className="session-badge">Complet</p> : null}
          <h3>{capitalize(dayLabel(parisDay(selected.startsAt).year, parisDay(selected.startsAt).month, parisDay(selected.startsAt).day))}</h3>
          {selectedDay.length > 1 ? (
            <div className="session-choices" role="group" aria-label="Horaires de cette journée">
              {selectedDay.map((session) => (
                <button key={session.id} type="button" aria-pressed={session.id === selected.id} onClick={() => setSelectedId(session.id)}>
                  {parisTime(session.startsAt)}
                </button>
              ))}
            </div>
          ) : null}
          <p className="session-line">{parisTime(selected.startsAt)} – {parisTime(selected.endsAt)}</p>
          {selected.place ? <p className="session-line">{selected.place}</p> : null}
          <p className="session-name">{selected.workshopTitle}</p>
          {selected.summary ? <p className="session-summary">{selected.summary}</p> : null}
          <a className="text-link" href="#presentation">Voir plus</a>
          <div className="session-foot">
            <div>
              {selected.priceCents != null ? <p className="session-price">{formatEuros(selected.priceCents)}</p> : null}
              <p className="session-seats">{seatsLabel(selected.remainingSeats, selected.state, { seats: selected.seatsMessage, full: selected.fullMessage }) || (soldOut ? 'Complet' : '')}</p>
            </div>
            {bookable && reserve ? (
              <a className="session-reserve" href={reserve.href}>Réserver ma place</a>
            ) : soldOut ? (
              <span className="session-reserve is-disabled">Complet</span>
            ) : reserve ? (
              <a className="text-link" href={reserve.href}>{reserve.label}</a>
            ) : null}
          </div>
        </article>
      </div>
    </section>
  )
}
