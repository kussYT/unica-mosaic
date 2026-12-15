'use client'

import { useActionState } from 'react'

import { createGiftCardAction, type GiftCardActionResult } from './gift-card-actions'

type Option = { id: string | number; label: string }

function CardForm({ entry, title, workshops }: { entry: 'counter' | 'already-sold'; title: string; workshops: Option[] }) {
  const [result, action, pending] = useActionState(createGiftCardAction, {} as GiftCardActionResult)
  return (
    <form action={action}>
      <h3>{title}</h3>
      <input type="hidden" name="entry" value={entry} />
      <label>Univers
        <select name="theme" required defaultValue="">
          <option value="">Choisir</option>
          <option value="kids">Enfants</option>
          <option value="adults">Adultes</option>
        </select>
      </label>
      <label>Type
        <select name="kind" required defaultValue="amount">
          <option value="amount">Montant libre</option>
          <option value="workshop">Atelier précis</option>
        </select>
      </label>
      <label>Atelier, si la carte est pour un atelier
        <select name="workshop" defaultValue="">
          <option value="">Aucun</option>
          {workshops.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>Montant, en euros <input name="amount" inputMode="decimal" required /></label>
      {entry === 'already-sold' ? (
        <label>Code déjà imprimé <input name="code" required autoComplete="off" /></label>
      ) : null}
      <label>Acheteur <input name="buyerName" required maxLength={200} /></label>
      <label>Offert par <input name="fromName" required maxLength={200} /></label>
      <label>Bénéficiaire (facultatif) <input name="recipientName" maxLength={200} /></label>
      <label>E-mail (facultatif, aucun envoi automatique) <input name="deliveryEmail" type="email" maxLength={254} /></label>
      {entry === 'already-sold' ? (
        <>
          <label>Date d’achat <input name="purchasedAt" type="date" /></label>
          <label>Date de validité (facultatif) <input name="expiresAt" type="date" /></label>
        </>
      ) : (
        <label>Date de validité (facultatif) <input name="expiresAt" type="date" /></label>
      )}
      <button type="submit" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer la carte'}</button>
      <div aria-live="polite">
        {result.success ? <p>{result.success}</p> : null}
        {result.error ? <p>{result.error}</p> : null}
      </div>
    </form>
  )
}

export function GiftCardCreateForms({ workshops }: { workshops: Option[] }) {
  return (
    <div className="unica-store-row">
      <CardForm entry="counter" title="Carte vendue à l’atelier" workshops={workshops} />
      <CardForm entry="already-sold" title="Carte déjà vendue" workshops={workshops} />
    </div>
  )
}
