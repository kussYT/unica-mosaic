'use client'

import { useState, type FormEvent } from 'react'

import { arrivalClock, defaultArrivalCopy } from '@/lib/arrival'
import { isPixelKidsWorkshop } from '@/lib/child-names'
import { formatEuros, priceUnitSuffix } from '@/lib/calendar'

import { bookingContactLink, computeBookingQuote, offersDeposit, type PaymentChoice } from '@/lib/booking-pricing'
import { SiteLink } from '@/components/SiteLink'

export type BookingFormSession = {
  sessionId: string
  workshopTitle: string
  startsAt: string
  whenLabel: string
  place: string | null
  remainingSeats: number
  unitPriceCents: number
  unitDepositCents: number
  priceUnit?: 'person' | 'duo'
}

export type BookingPayment = PaymentChoice | 'onsite'

export function BookingForm({
  session,
  checkoutAvailable,
  initialPaymentChoice,
  depositEnabled,
  onSiteEnabled,
  onlineFullEnabled,
  arrivalNotice = defaultArrivalCopy.notice,
  arrivalLeadMinutes = defaultArrivalCopy.leadMinutes,
}: {
  session: BookingFormSession
  checkoutAvailable: boolean
  initialPaymentChoice: BookingPayment
  depositEnabled: boolean
  onSiteEnabled: boolean
  onlineFullEnabled: boolean
  arrivalNotice?: string
  arrivalLeadMinutes?: number
}) {
  const [participants, setParticipants] = useState('1')
  const [paymentChoice, setPaymentChoice] = useState<BookingPayment>(initialPaymentChoice)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [childNames, setChildNames] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [giftCode, setGiftCode] = useState('')
  const [giftPreview, setGiftPreview] = useState<{
    totalCents: number
    coveredCents: number
    dueCents: number
    balanceAfterCents: number
  } | null>(null)
  const [giftPending, setGiftPending] = useState(false)

  const [confirmedOnSite, setConfirmedOnSite] = useState<string | null>(null)
  const seats = Number(participants)
  const validQuantity = Number.isSafeInteger(seats) && seats >= 1 && seats <= session.remainingSeats
  const pixelKids = isPixelKidsWorkshop(session.workshopTitle)
  const childCount = pixelKids && validQuantity ? seats : 0
  const canPayDeposit = depositEnabled && offersDeposit(session.unitPriceCents, session.unitDepositCents)
  const payingOnSite = onSiteEnabled && paymentChoice === 'onsite'
  const giftCoversAll = Boolean(giftPreview && giftPreview.dueCents === 0)
  const canSubmit = payingOnSite || giftCoversAll || (onlineFullEnabled && checkoutAvailable && paymentChoice !== 'onsite')
  let quote: ReturnType<typeof computeBookingQuote> | null = null
  if (validQuantity) {
    try {
      quote = computeBookingQuote({
        ...session,
        participants: seats,
        paymentChoice: paymentChoice === 'deposit' && canPayDeposit ? 'deposit' : 'full',
      })
    } catch {
      // Invalid totals cannot be submitted.
    }
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit || !quote || pending) return
    setError(null)
    if (giftCode.trim() && !giftPreview) {
      setError('Vérifiez le code cadeau avant de continuer.')
      return
    }
    if (giftCode.trim() && payingOnSite) {
      setError('Le code cadeau se saisit avec le paiement en ligne.')
      return
    }
    const names = Array.from({ length: childCount }, (_, index) => (childNames[index] || '').trim())
    if (childCount > 0 && names.some((name) => !name)) {
      setError(childCount === 1 ? 'Indiquez le prénom de l’enfant.' : `Indiquez le prénom de chacun des ${childCount} enfants.`)
      return
    }
    setPending(true)
    try {
      if (payingOnSite) {
        const response = await fetch('/api/reservation-sur-place/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: session.sessionId,
            firstName,
            lastName,
            email,
            phone,
            participants: seats,
            ...(childCount > 0 ? { childFirstNames: names } : {}),
          }),
        })
        const data = (await response.json()) as { reservationId?: number | string; error?: string }
        if (!response.ok || data.reservationId == null) {
          throw new Error(data.error || 'La réservation n’a pas pu être enregistrée.')
        }
        setPending(false)
        setConfirmedOnSite(String(data.reservationId))
        return
      }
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
          ...(childCount > 0 ? { childFirstNames: names } : {}),
          paymentChoice: paymentChoice === 'deposit' && canPayDeposit ? 'deposit' : 'full',
          giftCode: giftCode.trim(),
        }),
      })
      const data = (await response.json()) as { url?: string; error?: string; confirmed?: boolean; reservationId?: number | string }
      if (!response.ok) {
        throw new Error(data.error || 'Le paiement n’a pas pu démarrer.')
      }
      if (data.confirmed) {
        setPending(false)
        setConfirmedOnSite(`cadeau-${data.reservationId ?? ''}`)
        return
      }
      if (!data.url) throw new Error(data.error || 'Le paiement n’a pas pu démarrer.')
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
        <div className="arrival-note">
          <p className="arrival-clock">Arrivée à {arrivalClock(session.startsAt, arrivalLeadMinutes)}</p>
          {arrivalNotice.trim().split(/\n{2,}/).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <p>{session.remainingSeats} {session.remainingSeats === 1 ? 'place disponible' : 'places disponibles'}</p>
      </div>
      <label>
        Nombre de places
        <input name="participants" type="number" inputMode="numeric" min={1} max={session.remainingSeats}
          step={1} value={participants} onChange={(event) => { setParticipants(event.target.value); setGiftPreview(null) }} required />
      </label>
      <div className="booking-summary booking-totals" aria-live="polite">
        {quote ? (
          <ul>
            <li>Prix total <strong>{formatEuros(giftPreview?.totalCents ?? quote.totalCents)}</strong></li>
            {giftPreview ? (
              <>
                <li>Montant couvert <strong>{formatEuros(giftPreview.coveredCents)}</strong></li>
                <li>Reste à payer <strong>{formatEuros(giftPreview.dueCents)}</strong></li>
                <li>Solde de la carte après usage <strong>{formatEuros(giftPreview.balanceAfterCents)}</strong></li>
              </>
            ) : (
              <li>À régler <strong>{formatEuros(payingOnSite ? quote.totalCents : quote.chargeNowCents)}</strong></li>
            )}
          </ul>
        ) : <p>{validQuantity ? 'Le total dépasse la limite autorisée.' : `Choisissez entre 1 et ${session.remainingSeats} places.`}</p>}
      </div>

      {(canPayDeposit || onSiteEnabled) && <fieldset>
        <legend>Mode de paiement</legend>
        {onlineFullEnabled && <label className="booking-choice">
          <input
            type="radio"
            name="paymentChoice"
            value="full"
            checked={paymentChoice === 'full'}
            onChange={() => setPaymentChoice('full')}
          />
          <span>
            Intégralité maintenant ({formatEuros(session.unitPriceCents)} {priceUnitSuffix(session.priceUnit)})
            <small>Aucun solde restant sur place.</small>
          </span>
        </label>}
        {canPayDeposit && <label className="booking-choice">
          <input
            type="radio"
            name="paymentChoice"
            value="deposit"
            checked={paymentChoice === 'deposit'}
            onChange={() => setPaymentChoice('deposit')}
          />
          <span>
            Acompte maintenant ({formatEuros(session.unitDepositCents)} {priceUnitSuffix(session.priceUnit)})
            <small>Solde à régler sur place le jour de l’atelier. Cette option n’est ouverte que si Marie l’a réactivée.</small>
          </span>
        </label>}
        {onSiteEnabled && <label className="booking-choice">
          <input
            type="radio"
            name="paymentChoice"
            value="onsite"
            checked={paymentChoice === 'onsite'}
            onChange={() => setPaymentChoice('onsite')}
          />
          <span>
            Réserver et payer sur place ({formatEuros(session.unitPriceCents)} {priceUnitSuffix(session.priceUnit)})
            <small>La place est retenue. Le règlement se fait à l’atelier.</small>
          </span>
        </label>}
      </fieldset>}

      {(checkoutAvailable || onSiteEnabled) && <>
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
        {Array.from({ length: childCount }, (_, index) => (
          <label key={index}>
            {`Prénom de l’enfant ${index + 1}`}
            <input
              name={`childFirstName${index + 1}`}
              autoComplete="off"
              required
              maxLength={40}
              value={childNames[index] || ''}
              onChange={(event) => {
                const next = childNames.slice()
                next[index] = event.target.value
                setChildNames(next)
              }}
            />
          </label>
        ))}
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
        {!payingOnSite && <div className="booking-grid">
          <label>
            Code carte cadeau <span className="gift-optional">facultatif</span>
            <input
              name="giftCardCode"
              autoComplete="off"
              maxLength={80}
              value={giftCode}
              onChange={(event) => {
                setGiftCode(event.target.value)
                setGiftPreview(null)
              }}
            />
          </label>
          <button
            className="text-link"
            type="button"
            disabled={giftPending || pending || !giftCode.trim() || !validQuantity}
            onClick={async () => {
              setError(null)
              setGiftPending(true)
              try {
                const response = await fetch('/api/carte-cadeau/apercu/', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    code: giftCode.trim(),
                    sessionId: session.sessionId,
                    participants: seats,
                  }),
                })
                const data = (await response.json()) as {
                  error?: string
                  totalCents?: number
                  coveredCents?: number
                  dueCents?: number
                  balanceAfterCents?: number
                }
                if (!response.ok || data.dueCents == null || data.coveredCents == null || data.totalCents == null || data.balanceAfterCents == null) {
                  setGiftPreview(null)
                  throw new Error(data.error || 'Ce code cadeau n’est pas utilisable.')
                }
                setGiftPreview({
                  totalCents: data.totalCents,
                  coveredCents: data.coveredCents,
                  dueCents: data.dueCents,
                  balanceAfterCents: data.balanceAfterCents,
                })
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Ce code cadeau n’est pas utilisable.')
              } finally {
                setGiftPending(false)
              }
            }}
          >
            {giftPending ? 'Vérification…' : 'Vérifier le code'}
          </button>
        </div>}
      </>}

      {error ? (
        <p className="booking-error" role="alert">
          {error}
        </p>
      ) : null}

      {confirmedOnSite ? (
        <p className="form-privacy" role="status">
          {confirmedOnSite.startsWith('cadeau-')
            ? `Réservation confirmée, référence ${confirmedOnSite.slice('cadeau-'.length)}. La carte couvre la séance. Aucun paiement en ligne n’a été lancé.`
            : `Place réservée, référence ${confirmedOnSite}. Le paiement reste à faire sur place. Aucun paiement en ligne n’a été lancé.`}
        </p>
      ) : (
        <button className="button" type="submit" disabled={!canSubmit || !quote || pending}>
          {pending
            ? (payingOnSite || giftCoversAll ? 'Enregistrement…' : 'Redirection vers le paiement…')
            : payingOnSite
              ? 'Réserver sans paiement en ligne'
              : giftCoversAll
                ? 'Confirmer la réservation'
                : 'Continuer vers le paiement'}
        </button>
      )}
      {canSubmit ? (
        <p className="form-privacy">
          {payingOnSite
            ? 'La place est décomptée dès l’enregistrement. Marie confirmera l’encaissement dans le back-office.'
            : 'Les places sont temporairement retenues à l’ouverture du paiement par carte via Stripe.'}
        </p>
      ) : (
        <div className="booking-unavailable">
          <p>Le paiement en ligne est indisponible pour le moment.</p>
          <SiteLink className="text-link" href={bookingContactLink(session.workshopTitle, session.startsAt, validQuantity ? seats : undefined)}>
            Contacter l’atelier
          </SiteLink>
        </div>
      )}
    </form>
  )
}
