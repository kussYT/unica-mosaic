'use client'

import { useState, type FormEvent } from 'react'

import { formatEuros } from '@/lib/calendar'

import { bookingContactLink, computeBookingQuote, offersDeposit, type PaymentChoice } from '@/lib/booking-pricing'

export type BookingFormSession = {
  sessionId: string
  workshopTitle: string
  startsAt: string
  whenLabel: string
  place: string | null
  remainingSeats: number
  unitPriceCents: number
  unitDepositCents: number
}

export function BookingForm({
  session,
  checkoutAvailable,
  initialPaymentChoice,
}: { session: BookingFormSession; checkoutAvailable: boolean; initialPaymentChoice: PaymentChoice }) {
  const [participants, setParticipants] = useState('1')
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice>(initialPaymentChoice)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const seats = Number(participants)
  const validQuantity = Number.isSafeInteger(seats) && seats >= 1 && seats <= session.remainingSeats
  const canPayDeposit = offersDeposit(session.unitPriceCents, session.unitDepositCents)
  let quote: ReturnType<typeof computeBookingQuote> | null = null
  if (validQuantity) {
    try {
      quote = computeBookingQuote({ ...session, participants: seats, paymentChoice })
    } catch {
      // Invalid totals cannot be submitted.
    }
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!checkoutAvailable || !quote || pending) return
    setError(null)
    setPending(true)
    try {
      const response = await fetch('/api/checkout/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.sessionId,
          firstName,
          lastName,
          email,
          phone,
          participants: seats,
          paymentChoice,
        }),
      })
      const data = (await response.json()) as { url?: string; error?: string }
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Le paiement n’a pas pu démarrer.')
      }
      window.location.href = data.url
    } catch (err) {
      setPending(false)
      setError(err instanceof Error ? err.message : 'Le paiement n’a pas pu démarrer.')
    }
  }

  return (
    <form className="booking-form" onSubmit={onSubmit}>
      <div className="booking-summary">
        <h2>{session.workshopTitle}</h2>
        <p>{session.whenLabel}</p>
        {session.place && <p>{session.place}</p>}
        <p>{session.remainingSeats} {session.remainingSeats === 1 ? 'place disponible' : 'places disponibles'}</p>
      </div>
      <label>
        Nombre de places
        <input name="participants" type="number" inputMode="numeric" min={1} max={session.remainingSeats}
          step={1} value={participants} onChange={(event) => setParticipants(event.target.value)} required />
      </label>
      <div className="booking-summary booking-totals" aria-live="polite">
        {quote ? (
          <ul>
            <li>Prix total <strong>{formatEuros(quote.totalCents)}</strong></li>
            <li>À régler en ligne <strong>{formatEuros(quote.chargeNowCents)}</strong></li>
            <li>Solde sur place <strong>{formatEuros(quote.balanceAfterCents)}</strong></li>
          </ul>
        ) : <p>{validQuantity ? 'Le total dépasse la limite autorisée.' : `Choisissez entre 1 et ${session.remainingSeats} places.`}</p>}
      </div>

      {canPayDeposit && <fieldset>
        <legend>Mode de paiement</legend>
        <label className="booking-choice">
          <input
            type="radio"
            name="paymentChoice"
            value="deposit"
            checked={paymentChoice === 'deposit'}
            onChange={() => setPaymentChoice('deposit')}
          />
          <span>
            Acompte maintenant ({formatEuros(session.unitDepositCents)} / personne)
            <small>Solde à régler sur place le jour de l’atelier.</small>
          </span>
        </label>
        <label className="booking-choice">
          <input
            type="radio"
            name="paymentChoice"
            value="full"
            checked={paymentChoice === 'full'}
            onChange={() => setPaymentChoice('full')}
          />
          <span>
            Intégralité maintenant ({formatEuros(session.unitPriceCents)} / personne)
            <small>Aucun solde restant sur place.</small>
          </span>
        </label>
      </fieldset>}

      {checkoutAvailable && <>
        <div className="booking-grid">
          <label>
            Prénom
            <input
              name="firstName"
              autoComplete="given-name"
              required
              maxLength={80}
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </label>
          <label>
            Nom
            <input
              name="lastName"
              autoComplete="family-name"
              required
              maxLength={80}
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </label>
        </div>
        <label>
          E-mail
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Téléphone
          <input
            type="tel"
            name="phone"
            autoComplete="tel"
            maxLength={40}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
      </>}

      {error ? (
        <p className="booking-error" role="alert">
          {error}
        </p>
      ) : null}

      <button className="button" type="submit" disabled={!checkoutAvailable || !quote || pending}>
        {pending ? 'Redirection vers le paiement…' : 'Continuer vers le paiement'}
      </button>
      {checkoutAvailable ? (
        <p className="form-privacy">Les places sont temporairement retenues à l’ouverture du paiement par carte via Stripe.</p>
      ) : (
        <div className="booking-unavailable">
          <p>Le paiement en ligne est indisponible pour le moment.</p>
          <a className="text-link" href={bookingContactLink(session.workshopTitle, session.startsAt, validQuantity ? seats : undefined)}>
            Contacter l’atelier
          </a>
        </div>
      )}
    </form>
  )
}
