'use client'

import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { canBookSession } from '@/components/ActivityCard'
import { toneColors } from '@/lib/card-tones'
import {
  dayLabel,
  formatEuros,
  parisDay,
  parisTime,
  seatsLabel,
  type CalendarSession,
} from '@/lib/calendar'

const full = (session: CalendarSession) => session.state === 'full' || session.remainingSeats === 0

const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1)

const weekday = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date(iso)).replace('.', '').toUpperCase()

const monthShort = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', month: 'short' }).format(new Date(iso)).replace('.', '').toUpperCase()

export function SessionPicker({ sessions }: { sessions: CalendarSession[] }) {
  const upcoming = useMemo(
    () => sessions.filter((session) => session.state !== 'cancelled'),
    [sessions],
  )
  const initial = upcoming.find(canBookSession) ?? upcoming[0]
  const [selectedId, setSelectedId] = useState(initial?.id ?? '')
  const scroller = useRef<HTMLDivElement>(null)
  const selected = upcoming.find((session) => session.id === selectedId) ?? initial
  const colors = toneColors(selected?.tone || 'plum')
  const years = new Set(upcoming.map((session) => parisDay(session.startsAt).year))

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

  const bookable = canBookSession(selected)
  const soldOut = full(selected)
  const when = parisDay(selected.startsAt)
  const slide = (direction: number) => {
    scroller.current?.scrollBy({ left: direction * 220, behavior: 'smooth' })
  }

  return (
    <section className="section wrap session-picker" id="agenda" aria-label="Choisir une date" style={{ '--day-bg': colors.bg, '--day-fg': colors.fg } as CSSProperties}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">LES PROCHAINES DATES</p>
          <h2>Choisir une date</h2>
        </div>
      </div>
      <div className="date-row-wrap">
        {upcoming.length > 3 ? (
          <button type="button" className="date-arrow" aria-label="Dates précédentes" onClick={() => slide(-1)}>←</button>
        ) : null}
        <div className="date-row" ref={scroller}>
          {upcoming.map((session) => {
            const day = parisDay(session.startsAt)
            const pressed = session.id === selected.id
            const closed = full(session)
            const paint = toneColors(session.tone)
            return (
              <button
                key={session.id}
                type="button"
                className={`date-chip${pressed ? ' is-selected' : ''}${closed ? ' is-full' : ''}`}
                style={pressed && !closed ? { background: paint.bg, color: paint.fg } : undefined}
                aria-pressed={pressed}
                onClick={() => setSelectedId(session.id)}
              >
                <span>{weekday(session.startsAt)}</span>
                <b>{day.day}</b>
                <span>{monthShort(session.startsAt)}{years.size > 1 ? ` ${day.year}` : ''}</span>
                <small>{closed ? 'Complet' : seatsLabel(session.remainingSeats, session.state, { seats: session.seatsMessage, full: session.fullMessage })}</small>
              </button>
            )
          })}
        </div>
        {upcoming.length > 3 ? (
          <button type="button" className="date-arrow" aria-label="Dates suivantes" onClick={() => slide(1)}>→</button>
        ) : null}
      </div>
      <article className={`date-panel${soldOut ? ' is-full' : ''}`}>
        <h3>{capitalize(dayLabel(when.year, when.month, when.day))} {when.year}</h3>
        <p>{parisTime(selected.startsAt)} – {parisTime(selected.endsAt)}</p>
        {selected.place ? <p>{selected.place}</p> : null}
        <div className="date-panel-foot">
          <div>
            {selected.priceCents != null ? <p className="date-price">{formatEuros(selected.priceCents)}</p> : null}
            <p className="date-seats">{soldOut ? 'Complet' : seatsLabel(selected.remainingSeats, selected.state, { seats: selected.seatsMessage, full: selected.fullMessage })}</p>
          </div>
          {bookable ? (
            <a className="date-reserve" href={`/reserver/?session=${selected.id}`}>Réserver ma place</a>
          ) : soldOut ? (
            <span className="date-reserve is-disabled">Complet</span>
          ) : null}
        </div>
      </article>
    </section>
  )
}
