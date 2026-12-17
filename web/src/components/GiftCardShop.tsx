'use client'

import { useState, type CSSProperties } from 'react'

import { formatEuros } from '@/lib/calendar'
import { toneColors } from '@/lib/card-tones'
import { GIFT_AMOUNT_SHORTCUTS_CENTS, type GiftDelivery, type GiftKind, type GiftTheme } from '@/lib/gift-cards'

const themes: { id: GiftTheme; label: string; src: string; alt: string }[] = [
  { id: 'kids', label: 'Kids', src: '/media/carte-cadeau-kids.webp', alt: 'Visuel officiel de la carte cadeau Kids' },
  { id: 'adults', label: 'Adultes', src: '/media/carte-cadeau-adultes.webp', alt: 'Visuel officiel de la carte cadeau Adultes' },
]

type WorkshopOffer = { slug: string; name: string; priceCents: number; tone: string }

export function GiftCardShop({
  minimumCents,
  workshops,
  validity,
  howToUse,
}: {
  minimumCents: number
  workshops: WorkshopOffer[]
  validity: string
  howToUse: string
}) {
  const shortcuts = GIFT_AMOUNT_SHORTCUTS_CENTS.filter((cents) => cents >= minimumCents)
  const [step, setStep] = useState(0)
  const [theme, setTheme] = useState<GiftTheme | null>(null)
  const [kind, setKind] = useState<GiftKind | null>(null)
  const [workshopSlug, setWorkshopSlug] = useState<string | null>(null)
  const [amountCents, setAmountCents] = useState<number | null>(null)
  const [customEuros, setCustomEuros] = useState('')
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

  function chooseWorkshop(slug: string) {
    setKind('workshop')
    setWorkshopSlug(slug)
    setAmountCents(null)
    setCustomEuros('')
    setError('')
  }

  function chooseAmount(cents: number) {
    setKind('amount')
    setWorkshopSlug(null)
    setAmountCents(cents)
    setCustomEuros(String(cents / 100))
    setError('')
  }

  function typeAmount(value: string) {
    setCustomEuros(value)
    setKind('amount')
    setWorkshopSlug(null)
    setError('')
    const euros = Number(value.replace(',', '.').trim())
    if (!value.trim() || !Number.isFinite(euros)) {
      setAmountCents(null)
      return
    }
    setAmountCents(Math.round(euros * 100))
  }

  function continueFromOffer() {
    if (!theme) {
      setError('Choisissez un visuel.')
      return
    }
    if (kind === 'amount' && (amountCents == null || amountCents < minimumCents)) {
      setError(`Le montant minimum est ${formatEuros(minimumCents)}.`)
      return
    }
    if (!offerLabel) {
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
          amountCents: kind === 'workshop' ? workshop?.priceCents : amountCents,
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
      {validity ? <p className="gift-note">Validité : {validity}</p> : null}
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
                    {workshops.map((item) => {
                      const tone = toneColors(item.tone)
                      return (
                        <label
                          key={item.slug}
                          className="gift-workshop"
                          style={{ '--tone-bg': tone.bg, '--tone-fg': tone.fg } as CSSProperties}
                        >
                          <input
                            type="radio"
                            name="gift-offer"
                            checked={kind === 'workshop' && workshopSlug === item.slug}
                            onChange={() => chooseWorkshop(item.slug)}
                          />
                          <span>{item.name}</span>
                          <strong>{formatEuros(item.priceCents)}</strong>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              ) : null}
              <fieldset>
                <legend>Un montant libre</legend>
                <p className="gift-note">Minimum {formatEuros(minimumCents)}.</p>
                <div className="gift-amounts">
                  {shortcuts.map((cents) => (
                    <button
                      key={cents}
                      type="button"
                      className={kind === 'amount' && amountCents === cents ? 'is-selected' : undefined}
                      onClick={() => chooseAmount(cents)}
                    >
                      {formatEuros(cents)}
                    </button>
                  ))}
                </div>
                <label>
                  Autre montant, en euros
                  <input
                    inputMode="decimal"
                    name="gift-amount"
                    value={customEuros}
                    onChange={(event) => typeAmount(event.target.value)}
                    placeholder={String(minimumCents / 100)}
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
    </div>
  )
}
