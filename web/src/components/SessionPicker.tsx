'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { canBookSession } from '@/components/ActivityCard'
import { ArrowLeft, ArrowRight } from '@/components/Icons'
import { SiteLink } from '@/components/SiteLink'
import { arrivalClock, defaultArrivalCopy } from '@/lib/arrival'
import {
  dayLabel,
  parisDay,
  parisTime,
  priceUnitSuffix,
  type CalendarSession,
} from '@/lib/calendar'

const full = (session: CalendarSession) => session.state === 'full' || session.remainingSeats === 0

const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1)

const weekday = (iso: string) =>
  `${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date(iso)).replace('.', '').toUpperCase()}.`

const monthShort = (iso: string) =>
  `${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', month: 'short' }).format(new Date(iso)).replace('.', '').toUpperCase()}.`

const priceLabel = (cents: number) =>
  cents % 100 === 0
    ? `${new Intl.NumberFormat('fr-FR').format(cents / 100)} €`
    : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100)

const compactDuration = (minutes: number | null) => {
  if (!minutes || minutes < 1) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours && rest) return `${hours}h${String(rest).padStart(2, '0')}`
  if (hours) return `${hours}h`
  return `${rest} min`
}

const chipSeats = (session: CalendarSession) => {
  if (full(session)) return 'Complet'
  if (session.remainingSeats == null) {
    const custom = session.seatsMessage?.trim()
    return custom ? custom.replaceAll('{{places}}', '') : null
  }
  if (session.remainingSeats <= 0) return 'Complet'
  if (session.remainingSeats === 1) return '1 place !'
  if (session.remainingSeats === 2) return 'Plus que 2 places !'
  return `Encore ${session.remainingSeats} places`
}

const urgency = (session: CalendarSession) => {
  if (full(session) || session.remainingSeats == null || session.remainingSeats > 2 || session.remainingSeats < 1) return null
  return session.remainingSeats === 1 ? '1 place !' : 'Plus que 2 places !'
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 8.5V12l2.6 1.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ArrivalNote({
  startsAt,
  notice,
  leadMinutes,
}: {
  startsAt: string
  notice: string
  leadMinutes: number
}) {
  const clock = arrivalClock(startsAt, leadMinutes)
  if (!clock && !notice.trim()) return null
  return (
    <div className="arrival-note">
      {clock ? <p className="arrival-clock">Arrivée à {clock}</p> : null}
      {notice.trim().split(/\n{2,}/).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  )
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="11" r="1.7" fill="currentColor" />
    </svg>
  )
}

export function SessionPicker({
  sessions,
  arrivalNotice = defaultArrivalCopy.notice,
  arrivalLeadMinutes = defaultArrivalCopy.leadMinutes,
}: {
  sessions: CalendarSession[]
  arrivalNotice?: string
  arrivalLeadMinutes?: number
}) {
  const upcoming = useMemo(
    () => sessions.filter((session) => session.state !== 'cancelled'),
    [sessions],
  )
  const initial = upcoming.find(canBookSession) ?? upcoming[0]
  const [selectedId, setSelectedId] = useState(initial?.id ?? '')
  const [overflow, setOverflow] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const selected = upcoming.find((session) => session.id === selectedId) ?? initial
  const years = new Set(upcoming.map((session) => parisDay(session.startsAt).year))

  useEffect(() => {
    const row = scroller.current
    if (!row) return
    const measure = () => setOverflow(row.scrollWidth > row.clientWidth + 8)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [upcoming.length])

  if (!selected) {
    return (
      <section className="section wrap session-picker" id="agenda" aria-label="Choisir une date">
        <p className="eyebrow">LES PROCHAINES DATES</p>
        <h2>À vous de créer</h2>
        <p className="session-lead">Aucune session n’est programmée pour le moment. Les dates confirmées apparaîtront ici.</p>
      </section>
    )
  }

  const bookable = canBookSession(selected)
  const soldOut = full(selected)
  const when = parisDay(selected.startsAt)
  const duration = compactDuration(selected.durationMinutes)
  const scarce = urgency(selected)
  const slide = (direction: number) => {
    scroller.current?.scrollBy({ left: direction * 220, behavior: 'smooth' })
  }
  const countLabel = upcoming.length === 1 ? '1 prochaine session' : `${upcoming.length} prochaines sessions`

  return (
    <section className="section wrap session-picker" id="agenda" aria-label="Choisir une date">
      <header className="session-head">
        <div>
          <p className="eyebrow">LES PROCHAINES DATES</p>
          <h2>À vous de créer</h2>
          <p className="session-lead">Choisissez le moment qui vous convient.</p>
        </div>
        {overflow ? (
          <div className="date-arrows">
            <button type="button" className="date-arrow" aria-label="Dates précédentes" onClick={() => slide(-1)}>
              <ArrowLeft />
            </button>
            <button type="button" className="date-arrow" aria-label="Dates suivantes" onClick={() => slide(1)}>
              <ArrowRight />
            </button>
          </div>
        ) : null}
      </header>
      <p className="session-count">{countLabel}</p>
      <div className="date-row" ref={scroller}>
        {upcoming.map((session) => {
          const day = parisDay(session.startsAt)
          const pressed = session.id === selected.id
          const closed = full(session)
          const seats = chipSeats(session)
          return (
            <button
              key={session.id}
              type="button"
              className={`date-chip${pressed ? ' is-selected' : ''}${closed ? ' is-full' : ''}`}
              aria-pressed={pressed}
              onClick={() => setSelectedId(session.id)}
            >
              <span>{weekday(session.startsAt)}</span>
              <b>{day.day}</b>
              <span>{monthShort(session.startsAt)}{years.size > 1 ? ` ${day.year}` : ''}</span>
              {seats ? <small>{seats}</small> : null}
              {pressed ? <i className="date-chip-mark" aria-hidden="true" /> : null}
            </button>
          )
        })}
      </div>
      <article className={`date-panel${soldOut ? ' is-full' : ''}`}>
        <div className="date-tesserae" aria-hidden="true">
          <i /><i /><i /><i />
        </div>
        <p className="eyebrow">VOTRE MOMENT CRÉATIF</p>
        <h3>{capitalize(dayLabel(when.year, when.month, when.day))}</h3>
        <p className="date-meta">
          <ClockIcon />
          <span>{parisTime(selected.startsAt)} – {parisTime(selected.endsAt)}{duration ? ` · ${duration}` : ''}</span>
        </p>
        {selected.place ? (
          <p className="date-meta">
            <PinIcon />
            <span>{selected.place}</span>
          </p>
        ) : null}
        <ArrivalNote startsAt={selected.startsAt} notice={arrivalNotice} leadMinutes={arrivalLeadMinutes} />
        <div className="date-book">
          <div>
            {selected.priceCents != null ? (
              <p className="date-price">
                <b>{priceLabel(selected.priceCents)}</b>
                <span>{priceUnitSuffix(selected.priceUnit)}</span>
              </p>
            ) : null}
            {scarce ? <p className="date-urgency">{scarce}</p> : null}
          </div>
          {bookable ? (
            <SiteLink className="date-reserve" href={`/reserver/?session=${selected.id}`}>
              Réserver ma place <ArrowRight />
            </SiteLink>
          ) : soldOut ? (
            <span className="date-reserve is-disabled">Complet</span>
          ) : null}
        </div>
      </article>
    </section>
  )
}
