'use client'

import { useState } from 'react'

import { formatEuros } from '@/lib/calendar'
import type { GiftDelivery, GiftKind, GiftTheme } from '@/lib/gift-cards'

const themes: { id: GiftTheme; label: string; src: string; alt: string }[] = [
  { id: 'kids', label: 'Kids', src: '/media/carte-cadeau-kids.webp', alt: 'Visuel officiel de la carte cadeau Kids' },
  { id: 'adults', label: 'Adultes', src: '/media/carte-cadeau-adultes.webp', alt: 'Visuel officiel de la carte cadeau Adultes' },
]

type WorkshopOffer = { slug: string; name: string; priceCents: number }

function eurosToCents(raw: string) {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [whole, fraction = ''] = cleaned.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function GiftCardShop({
  amountsCents,
  minimumCents,
  workshops,
  validity,
  validityMonths,
  howToUse,
}: {
  amountsCents: number[]
  minimumCents: number
  workshops: WorkshopOffer[]
  validity: string
  validityMonths: number | null
  howToUse: string
}) {
  const open = minimumCents > 0 || workshops.length > 0
  const [step, setStep] = useState(0)
  const [theme, setTheme] = useState<GiftTheme | null>(null)
  const [kind, setKind] = useState<GiftKind | null>(null)
  const [workshopSlug, setWorkshopSlug] = useState<string | null>(null)
  const [amountCents, setAmountCents] = useState<number | null>(null)
  const [amountText, setAmountText] = useState('')
  const [fromName, setFromName] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [message, setMessage] = useState('')
  const [buyerEmail, setBuyerEmail] = useState('')
  const [delivery, setDelivery] = useState<GiftDelivery>('buyer')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const visual = themes.find((item) => item.id === theme)
  const workshop = workshops.find((item) => item.slug === workshopSlug)
  const offerLabel = kind === 'workshop' && workshop
    ? `${workshop.name} · ${formatEuros(workshop.priceCents)}`
    : kind === 'amount' && amountCents
      ? formatEuros(amountCents)
      : ''
  const deliveryEmail = delivery === 'recipient' ? recipientEmail.trim() : buyerEmail.trim()

  function chooseOffer(nextKind: GiftKind, value: string) {
    setKind(nextKind)
    setError('')
    if (nextKind === 'workshop') {
      setWorkshopSlug(value)
      setAmountCents(null)
      setAmountText('')
    } else {
      setAmountCents(Number(value))
      setAmountText('')
      setWorkshopSlug(null)
    }
  }

  function continueFromOffer() {
    if (!theme) {
      setError('Choisissez un visuel.')
      return
    }
    if (kind === 'amount') {
      const typed = amountText.trim() ? eurosToCents(amountText) : amountCents
      if (typed == null || typed < minimumCents) {
        setError(`Le montant minimum est ${formatEuros(minimumCents)}.`)
        return
      }
      setAmountCents(typed)
    } else if (!offerLabel) {
      setError('Choisissez un atelier ou un montant.')
      return
    }
    setError('')
    setStep(1)
  }

  function continueFromDetails() {
    if (fromName.trim().length < 2) {
      setError('Indiquez le nom de la personne qui offre.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
      setError('Indiquez votre e-mail.')
      return
    }
    if (delivery === 'recipient' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      setError('Indiquez l’e-mail du bénéficiaire.')
      return
    }
    setError('')
    setStep(2)
  }

  async function pay() {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/cartes-cadeaux', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          theme,
          kind,
          workshopSlug,
          amountCents: kind === 'amount' ? (amountText.trim() ? eurosToCents(amountText) : amountCents) : null,
          fromName,
          recipientName,
          message,
          buyerEmail,
          delivery,
          recipientEmail,
        }),
      })
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null
      if (!response.ok || !data?.url) {
        setError(data?.error || 'Le paiement n’a pas pu commencer.')
        setLoading(false)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError('Le paiement n’a pas pu commencer. Réessayez dans un instant.')
      setLoading(false)
    }
  }

  return (
    <div className="gift-shop">
      {howToUse ? <p className="gift-note">{howToUse}</p> : null}
      {validityMonths ? <p className="gift-note">Validité : {validityMonths} mois</p> : null}
      {validity ? <p className="gift-note">{validity}</p> : null}
      {!open ? (
        <p className="gift-closed" role="status">Aucun montant n’est proposé pour le moment, et aucun atelier n’est encore proposé à offrir.</p>
      ) : (
        <>
          <ol className="gift-steps" aria-label="Étapes">
            {['Visuel et offre', 'Personnalisation', 'Aperçu'].map((label, index) => (
              <li key={label} aria-current={step === index ? 'step' : undefined}>{label}</li>
            ))}
          </ol>

          {step === 0 ? (
            <section aria-labelledby="gift-visual">
              <h2 id="gift-visual">Choisir le visuel</h2>
              <div className="gift-themes" role="radiogroup" aria-label="Visuel de la carte">
                {themes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={theme === item.id}
                    className={theme === item.id ? 'is-selected' : undefined}
                    onClick={() => { setTheme(item.id); setError('') }}
                  >
                    <img src={item.src} alt={item.alt} width={1241} height={591} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
              <h2>Choisir l’offre</h2>
              {workshops.length > 0 ? (
                <fieldset>
                  <legend>Un atelier</legend>
                  <div className="gift-options">
                    {workshops.map((item) => (
                      <label key={item.slug}>
                        <input
                          type="radio"
                          name="gift-offer"
                          checked={kind === 'workshop' && workshopSlug === item.slug}
                          onChange={() => chooseOffer('workshop', item.slug)}
                        />
                        <span>{item.name}</span>
                        <strong>{formatEuros(item.priceCents)}</strong>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <fieldset>
                <legend>Un montant</legend>
                <div className="gift-options">
                  {amountsCents.map((cents) => (
                    <label key={cents}>
                      <input
                        type="radio"
                        name="gift-offer"
                        checked={kind === 'amount' && !amountText && amountCents === cents}
                        onChange={() => chooseOffer('amount', String(cents))}
                      />
                      <span>Montant</span>
                      <strong>{formatEuros(cents)}</strong>
                    </label>
                  ))}
                </div>
                <label>
                  Autre montant, minimum {formatEuros(minimumCents)}
                  <input
                    inputMode="decimal"
                    value={amountText}
                    placeholder={formatEuros(minimumCents)}
                    onChange={(event) => {
                      setAmountText(event.target.value)
                      setKind('amount')
                      setWorkshopSlug(null)
                      setAmountCents(eurosToCents(event.target.value))
                      setError('')
                    }}
                  />
                </label>
              </fieldset>
              {error ? <p className="gift-error" role="alert">{error}</p> : null}
              <button className="button" type="button" onClick={continueFromOffer}>Continuer</button>
            </section>
          ) : null}

          {step === 1 ? (
            <section aria-labelledby="gift-details">
              <h2 id="gift-details">Personnaliser</h2>
              <label>
                Offert par
                <input value={fromName} onChange={(event) => setFromName(event.target.value)} autoComplete="name" required maxLength={80} />
              </label>
              <label>
                Bénéficiaire <span className="gift-optional">facultatif</span>
                <input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} maxLength={80} />
              </label>
              <label>
                Message <span className="gift-optional">facultatif, non imprimé sur la carte</span>
                <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={500} rows={4} />
              </label>
              <label>
                Votre e-mail
                <input type="email" value={buyerEmail} onChange={(event) => setBuyerEmail(event.target.value)} autoComplete="email" required maxLength={200} />
              </label>
              <fieldset>
                <legend>E-mail de livraison</legend>
                <label className="gift-radio">
                  <input type="radio" name="delivery" checked={delivery === 'buyer'} onChange={() => setDelivery('buyer')} />
                  Me l’envoyer
                </label>
                <label className="gift-radio">
                  <input type="radio" name="delivery" checked={delivery === 'recipient'} onChange={() => setDelivery('recipient')} />
                  L’envoyer au bénéficiaire
                </label>
                {delivery === 'recipient' ? (
                  <label>
                    E-mail du bénéficiaire
                    <input type="email" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} required maxLength={200} />
                  </label>
                ) : null}
              </fieldset>
              {error ? <p className="gift-error" role="alert">{error}</p> : null}
              <div className="gift-actions">
                <button className="text-link" type="button" onClick={() => { setError(''); setStep(0) }}>Retour</button>
                <button className="button" type="button" onClick={continueFromDetails}>Voir l’aperçu</button>
              </div>
            </section>
          ) : null}

          {step === 2 && visual ? (
            <section aria-labelledby="gift-preview">
              <h2 id="gift-preview">Aperçu</h2>
              <figure className="gift-preview">
                <img src={visual.src} alt={visual.alt} width={1241} height={591} />
                <figcaption>
                  <span>{visual.label}</span>
                  <strong>{offerLabel}</strong>
                </figcaption>
              </figure>
              <dl className="gift-summary">
                <div><dt>Offert par</dt><dd>{fromName.trim()}</dd></div>
                {recipientName.trim() ? <div><dt>Pour</dt><dd>{recipientName.trim()}</dd></div> : null}
                {message.trim() ? <div><dt>Message</dt><dd>{message.trim()}</dd></div> : null}
                <div><dt>Livraison</dt><dd>{deliveryEmail}</dd></div>
              </dl>
              <p className="gift-note">Le paiement se fait en ligne. La carte n’est utilisable qu’une fois le paiement confirmé.</p>
              {error ? <p className="gift-error" role="alert">{error}</p> : null}
              <div className="gift-actions">
                <button className="text-link" type="button" onClick={() => { setError(''); setStep(1) }} disabled={loading}>Retour</button>
                <button className="button" type="button" onClick={pay} disabled={loading}>
                  {loading ? 'Redirection vers le paiement…' : 'Payer'}
                </button>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}
