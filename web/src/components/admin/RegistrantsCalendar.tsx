import type { AdminViewServerProps } from 'payload'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { userRole } from '@/access/roles'
import {
  WEEKDAYS,
  buildMonth,
  dayLabel,
  formatEuros,
  monthLabel,
  parisDay,
  parisTime,
  parisToday,
  shiftMonth,
} from '@/lib/calendar'
import { formatSessionWhen } from '@/lib/catalogue'
import {
  cancellationNotice,
  lastStaffCancellationLine,
  planStaffCancellation,
} from '@/lib/staff-registration-cancel'
import type { Reservation, Session } from '@/payload-types'

import { CancelRegistration } from './CancelRegistration'
import styles from './registrants-calendar.module.css'

const SESSION_STATE: Record<Session['state'], string> = {
  scheduled: 'Programmée',
  full: 'Complète',
  cancelled: 'Annulée',
}

const toneClass: Record<PaymentTone, string> = {
  unpaid: styles.unpaid,
  deposit: styles.deposit,
  paid: styles.paid,
  exception: styles.exception,
}

const RESERVATION_STATUS: Record<Reservation['status'], string> = {
  pending: 'En attente',
  held: 'Retenue temporaire',
  confirmed: 'Confirmée',
  expired: 'Expirée',
  cancelled: 'Annulée',
}

type PaymentTone = 'unpaid' | 'deposit' | 'paid' | 'exception'

type PaymentView = {
  mode: string
  situation: string
  note: string | null
  paidCents: number
  balanceCents: number
  tone: PaymentTone
}

const cents = (value: unknown) => {
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isFinite(number) || number < 0) return 0
  return Math.round(number)
}

const wholeNumber = (value: unknown) => {
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : Number.NaN
  return Number.isInteger(number) ? number : null
}

/** Payé seulement si un montant a été encaissé. Le mode choisi ne suffit pas. */
export const describePayment = (reservation: Pick<Reservation, 'origin' | 'paymentMode' | 'paymentStatus' | 'paidCents' | 'balanceCents' | 'totalCents'> & { payOnSite?: boolean | null }): PaymentView => {
  const paid = cents(reservation.paidCents)
  const total = cents(reservation.totalCents)
  const balance = reservation.balanceCents == null ? Math.max(0, total - paid) : cents(reservation.balanceCents)
  const mode = reservation.paymentMode
  const manual = mode === 'none' || (mode == null && reservation.origin !== 'online')
  const modeLabel = reservation.payOnSite ? 'Sur place' : mode === 'deposit' ? 'Acompte' : mode === 'full' ? 'Intégralité' : manual ? 'Manuel' : 'Non précisé'
  const collected = reservation.paymentStatus === 'paid' && paid > 0

  if (reservation.paymentStatus === 'exception') {
    return { mode: modeLabel, situation: 'Exception à réconcilier', note: null, paidCents: paid, balanceCents: balance, tone: 'exception' }
  }
  if (reservation.payOnSite && collected) {
    return { mode: modeLabel, situation: 'Paiement encaissé sur place', note: null, paidCents: paid, balanceCents: balance, tone: 'paid' }
  }
  if (reservation.payOnSite) {
    return { mode: modeLabel, situation: 'Réservation confirmée, paiement à encaisser sur place', note: null, paidCents: paid, balanceCents: balance, tone: 'deposit' }
  }
  if (collected && balance > 0) {
    return { mode: modeLabel, situation: 'Acompte payé, solde restant', note: null, paidCents: paid, balanceCents: balance, tone: 'deposit' }
  }
  if (collected && balance === 0) {
    return { mode: modeLabel, situation: 'Intégralité payée', note: null, paidCents: paid, balanceCents: balance, tone: 'paid' }
  }

  const note = reservation.paymentStatus === 'pending'
    ? 'Paiement en cours'
    : reservation.paymentStatus === 'failed'
      ? 'Échec ou abandon'
      : manual || reservation.origin === 'manual'
        ? 'Inscription manuelle non encaissée'
        : paid === 0
          ? 'Aucun montant encaissé'
          : null
  return { mode: modeLabel, situation: 'Non payée', note, paidCents: paid, balanceCents: balance, tone: 'unpaid' }
}

type ListedSession = {
  id: number
  title: string
  startsAt: string
  endsAt: string
  place: string | null
  state: Session['state']
  capacity: number | null
  remainingSeats: number | null
  dayKey: string
}

const readParam = (params: AdminViewServerProps['searchParams'], key: string) => {
  const value = params?.[key]
  return Array.isArray(value) ? value[0] : value
}

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`

const parseMonth = (value: string | undefined, fallback: { year: number; month: number }) => {
  const match = value?.match(/^(\d{4})-(\d{2})$/)
  if (!match) return fallback
  const year = Number(match[1])
  const month = Number(match[2])
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return fallback
  return { year, month }
}

const calendarHref = (query: { mois: string; jour?: string; session?: string }, anchor = false) => {
  const params = new URLSearchParams()
  params.set('mois', query.mois)
  if (query.jour) params.set('jour', query.jour)
  if (query.session) params.set('session', query.session)
  return `/admin/calendrier/?${params.toString()}${anchor ? '#inscrits' : ''}`
}

const workshopTitle = (workshop: Session['workshop']) => {
  if (!workshop || typeof workshop !== 'object') return 'Atelier'
  if (workshop.slug === 'recolle-toi-meuf') return 'Recolle-toi Meuf'
  return workshop.title || 'Atelier'
}

const placesRestantes = (count: number) => (count === 1 ? '1 place restante' : `${count} places restantes`)

const placesMax = (count: number) => (count === 1 ? '1 place au maximum' : `${count} places au maximum`)

const inscriptionCount = (count: number) => (count === 1 ? '1 inscription' : `${count} inscriptions`)

const participantCount = (count: number) => (count === 1 ? '1 participant' : `${count} participants`)

export async function RegistrantsCalendar({ payload, searchParams, user }: AdminViewServerProps) {
  if (!user) redirect('/admin/login/?redirect=%2Fadmin%2Fcalendrier%2F')
  if (!userRole(user)) notFound()

  const today = parisToday()
  const shown = parseMonth(readParam(searchParams, 'mois'), today)
  const { year, month, days, lead } = buildMonth(shown.year, shown.month)
  const currentKey = monthKey(year, month)
  const windowStart = new Date(Date.UTC(year, month - 1, 1, -36, 0, 0)).toISOString()
  const windowEnd = new Date(Date.UTC(year, month - 1, days + 2, 0, 0, 0)).toISOString()

  const found = await payload.find({
    collection: 'sessions',
    user,
    overrideAccess: false,
    draft: false,
    depth: 1,
    pagination: false,
    sort: 'startsAt',
    where: {
      and: [
        { _status: { equals: 'published' } },
        { startsAt: { greater_than_equal: windowStart } },
        { startsAt: { less_than: windowEnd } },
      ],
    },
  })

  const sessions: ListedSession[] = found.docs.flatMap((doc) => {
    if (!doc.startsAt || !doc.endsAt) return []
    const day = parisDay(doc.startsAt)
    if (day.year !== year || day.month !== month) return []
    const place = typeof doc.place === 'string' && doc.place.trim() ? doc.place.trim() : null
    return [{
      id: doc.id,
      title: workshopTitle(doc.workshop),
      startsAt: doc.startsAt,
      endsAt: doc.endsAt,
      place,
      state: doc.state,
      capacity: wholeNumber(doc.capacity),
      remainingSeats: wholeNumber(doc.remainingSeats),
      dayKey: day.key,
    }]
  }).sort((a, b) => a.startsAt.localeCompare(b.startsAt))

  const byDay = new Map<string, ListedSession[]>()
  for (const session of sessions) {
    const list = byDay.get(session.dayKey) ?? []
    list.push(session)
    byDay.set(session.dayKey, list)
  }

  const requestedDay = readParam(searchParams, 'jour')
  const dayMatch = requestedDay?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  let selectedDay = dayMatch
    && Number(dayMatch[1]) === year
    && Number(dayMatch[2]) === month
    && Number(dayMatch[3]) >= 1
    && Number(dayMatch[3]) <= days
    ? `${dayMatch[1]}-${dayMatch[2]}-${dayMatch[3]}`
    : null
  const requestedId = readParam(searchParams, 'session')
  let selectedSession = sessions.find((session) => String(session.id) === requestedId) ?? null
  if (selectedSession && selectedDay && selectedSession.dayKey !== selectedDay) selectedSession = null
  if (selectedSession && !selectedDay) selectedDay = selectedSession.dayKey

  const opened = selectedSession
    ? [selectedSession]
    : selectedDay
      ? sessions.filter((session) => session.dayKey === selectedDay)
      : []

  const reservations = opened.length === 0
    ? []
    : (await payload.find({
        collection: 'reservations',
        user,
        overrideAccess: false,
        depth: 0,
        pagination: false,
        sort: 'lastName',
        where: { session: { in: opened.map((session) => session.id) } },
      })).docs

  const people = new Map<number, Reservation[]>()
  for (const reservation of reservations) {
    const sessionId = typeof reservation.session === 'object' ? reservation.session.id : reservation.session
    const list = people.get(sessionId) ?? []
    list.push(reservation)
    people.set(sessionId, list)
  }
  for (const list of people.values()) {
    list.sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr', { sensitivity: 'base' })
      || a.firstName.localeCompare(b.firstName, 'fr', { sensitivity: 'base' }))
  }

  const previous = shiftMonth(year, month, -1)
  const next = shiftMonth(year, month, 1)
  const isCurrentMonth = year === today.year && month === today.month
  const selectedLabel = selectedDay
    ? `${dayLabel(year, month, Number(selectedDay.slice(-2)))} ${year}`
    : null

  return (
    <section className={styles.root}>
      <p className={styles.eyebrow}>UNICA MOSAÏQUE</p>
      <h1>Calendrier des inscrits</h1>
      <p className={styles.intro}>
        Sessions d’ateliers publiées. Un clic sur un jour ou une session affiche les personnes inscrites, le paiement et le solde en euros.
      </p>
      <p className={styles.back}>
        <Link href="/admin/">Retour au tableau de bord</Link>
      </p>
      <nav className={styles.nav} aria-label="Changer de mois">
        <Link className={styles.move} href={calendarHref({ mois: monthKey(previous.year, previous.month) })}>
          <span aria-hidden="true">←</span>
          <span className={styles.sr}>Mois précédent, {monthLabel(previous.year, previous.month)}</span>
        </Link>
        <h2 className={styles.month}>{monthLabel(year, month)}</h2>
        <Link className={styles.move} href={calendarHref({ mois: monthKey(next.year, next.month) })}>
          <span aria-hidden="true">→</span>
          <span className={styles.sr}>Mois suivant, {monthLabel(next.year, next.month)}</span>
        </Link>
      </nav>
      {isCurrentMonth ? null : (
        <p className={styles.today}>
          <Link href={calendarHref({ mois: monthKey(today.year, today.month) })}>Revenir au mois en cours</Link>
        </p>
      )}
      <p>{sessions.length === 0 ? 'Aucune session publiée ce mois-ci.' : sessions.length === 1 ? '1 session publiée ce mois-ci.' : `${sessions.length} sessions publiées ce mois-ci.`}</p>
      <div className={styles.board}>
        <div className={styles.weekdays} aria-hidden="true">
          {WEEKDAYS.map((weekday) => <span key={weekday}>{weekday}</span>)}
        </div>
        <div className={styles.grid}>
          {Array.from({ length: lead }, (_, index) => <div className={styles.pad} key={`pad-${index}`} />)}
          {Array.from({ length: days }, (_, index) => {
            const day = index + 1
            const key = `${currentKey}-${String(day).padStart(2, '0')}`
            const daySessions = byDay.get(key) ?? []
            const label = `${dayLabel(year, month, day)} ${year}`
            const selected = key === selectedDay
            const todayCell = key === today.key
            if (daySessions.length === 0) {
              return (
                <div className={`${styles.day}${todayCell ? ` ${styles.dayToday}` : ''}`} key={key}>
                  <span className={styles.quiet}>{day}</span>
                  <span className={styles.sr}>{label}, aucune session publiée</span>
                </div>
              )
            }
            const dayTarget = daySessions.length === 1
              ? calendarHref({ mois: currentKey, jour: key, session: String(daySessions[0].id) }, true)
              : calendarHref({ mois: currentKey, jour: key }, true)
            return (
              <div
                className={`${styles.day} ${styles.dayHas}${selected ? ` ${styles.daySelected}` : ''}${todayCell ? ` ${styles.dayToday}` : ''}`}
                key={key}
              >
                <Link className={styles.dayNumber} href={dayTarget} aria-current={selected ? 'date' : undefined}>
                  {day}
                  <span className={styles.sr}>
                    {daySessions.length === 1
                      ? `, ${label}, voir les inscrits`
                      : `, ${label}, voir les inscrits des ${daySessions.length} sessions`}
                  </span>
                </Link>
                <ul className={styles.sessions}>
                  {daySessions.map((session) => {
                    const active = selectedSession?.id === session.id
                    return (
                      <li key={session.id}>
                        <Link
                          className={`${styles.sessionLink}${active ? ` ${styles.sessionSelected}` : ''}${session.state === 'cancelled' ? ` ${styles.cancelled}` : ''}`}
                          href={calendarHref({ mois: currentKey, jour: key, session: String(session.id) }, true)}
                          aria-current={active ? 'true' : undefined}
                        >
                          {session.state === 'cancelled' ? 'Annulée · ' : ''}
                          {session.title} · {parisTime(session.startsAt)}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </div>
      <div className={styles.panel} id="inscrits">
        {opened.length === 0 ? (
          <p className={styles.empty}>Choisissez un jour ou une session pour afficher les inscrits.</p>
        ) : (
          <>
            <h2>{selectedLabel ? `Inscrits du ${selectedLabel}` : 'Inscrits'}</h2>
            {selectedDay && byDay.get(selectedDay) && byDay.get(selectedDay)!.length > 1 && selectedSession ? (
              <p>
                <Link href={calendarHref({ mois: currentKey, jour: selectedDay }, true)}>
                  Voir toutes les sessions de ce jour
                </Link>
              </p>
            ) : null}
            {opened.map((session) => {
              const rows = people.get(session.id) ?? []
              const participants = rows.reduce((sum, row) => sum + (wholeNumber(row.participants) ?? 0), 0)
              return (
                <article className={styles.session} key={session.id} aria-labelledby={`session-${session.id}`}>
                  <h3 id={`session-${session.id}`}>{session.title}</h3>
                  <p className={styles.meta}>{formatSessionWhen(session.startsAt, session.endsAt)}</p>
                  <p className={styles.meta}>
                    {SESSION_STATE[session.state] ?? 'État non reconnu'}
                    {session.place ? ` · ${session.place}` : ''}
                    {session.capacity != null ? ` · ${placesMax(session.capacity)}` : ''}
                    {session.remainingSeats != null && session.state !== 'cancelled' ? ` · ${placesRestantes(session.remainingSeats)}` : ''}
                  </p>
                  <p className={styles.meta}>
                    <Link className={styles.fiche} href={`/admin/collections/sessions/${session.id}`}>Ouvrir la fiche session</Link>
                  </p>
                  {rows.length === 0 ? (
                    <p>Aucune personne inscrite à cette session.</p>
                  ) : (
                    <>
                      <p className={styles.count}>{inscriptionCount(rows.length)} · {participantCount(participants)}</p>
                      <div className={styles.tableWrap}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th scope="col">Prénom</th>
                              <th scope="col">Nom</th>
                              <th className={styles.figure} scope="col">Participants</th>
                              <th scope="col">Mode de paiement</th>
                              <th scope="col">Statut de la réservation</th>
                              <th className={styles.figure} scope="col">Montant payé</th>
                              <th className={styles.figure} scope="col">Solde</th>
                              <th scope="col">Situation</th>
                              <th scope="col">Annulation</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((reservation) => {
                              const payment = describePayment(reservation)
                              const count = wholeNumber(reservation.participants)
                              const active = reservation.status === 'confirmed' || reservation.status === 'held'
                              const plan = active ? planStaffCancellation(reservation) : null
                              const cancellationLine = reservation.status === 'cancelled'
                                ? lastStaffCancellationLine(reservation.adminNote)
                                : null
                              return (
                                <tr key={reservation.id}>
                                  <td>
                                    <Link href={`/admin/collections/reservations/${reservation.id}`}>
                                      {reservation.firstName}
                                      <span className={styles.sr}> — ouvrir la fiche</span>
                                    </Link>
                                  </td>
                                  <td>{reservation.lastName}</td>
                                  <td className={styles.figure}>{count ?? '—'}</td>
                                  <td>{payment.mode}</td>
                                  <td>{RESERVATION_STATUS[reservation.status] ?? 'Statut non reconnu'}</td>
                                  <td className={styles.figure}>{formatEuros(payment.paidCents)}</td>
                                  <td className={styles.figure}>{formatEuros(payment.balanceCents)}</td>
                                  <td>
                                    {cancellationLine ? (
                                      <span className={styles.cancellationLine}>{cancellationLine}</span>
                                    ) : (
                                      <span className={`${styles.situation} ${toneClass[payment.tone]}`}>
                                        {payment.situation}
                                        {payment.note ? <span className={styles.note}>{payment.note}</span> : null}
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    {plan?.kind === 'local' || plan?.kind === 'refund' ? (
                                      <CancelRegistration
                                        reservationId={reservation.id}
                                        firstName={reservation.firstName}
                                        lastName={reservation.lastName}
                                        notice={cancellationNotice(plan)}
                                      />
                                    ) : plan?.kind === 'refuse' ? (
                                      <p className={styles.cancelBlocked}>{cancellationNotice(plan)}</p>
                                    ) : null}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </article>
              )
            })}
          </>
        )}
      </div>
    </section>
  )
}
