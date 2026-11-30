'use client'

import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { runStoreAction, type StoreResult } from './store-actions'

const tasks = [
  { id: 'reservation', label: 'Réserver des places' },
  { id: 'date', label: 'Ajouter une date' },
  { id: 'stock', label: 'Gérer le stock' },
] as const

type Operation = (typeof tasks)[number]['id']
type Option = { id: string | number; label: string }
type AvailableSession = Option & { remaining: number }
type StockItem = Option & { stock: number }

function StoreForm({ operation, children, submit, disabled = false }: {
  operation: Operation; children: ReactNode; submit?: string; disabled?: boolean
}) {
  const [result, dispatch, pending] = useActionState(runStoreAction.bind(null, operation), {} as StoreResult)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (result.success) form.current?.reset()
  }, [result])
  return (
    <form ref={form} onSubmit={(event) => {
      event.preventDefault()
      if (pending) return
      const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter)
      startTransition(() => dispatch(data))
    }}>
      <fieldset disabled={pending || disabled}>
        {children}
        {submit && <button className="unica-store-submit" type="submit">{pending ? 'Enregistrement…' : submit}</button>}
      </fieldset>
      <div className="unica-store-feedback" aria-live="polite">
        {result.success && <p className="is-success">{result.success}</p>}
        {result.error && <p className="is-error">{result.error}</p>}
      </div>
    </form>
  )
}

export function StoreForms({ today, workshops, sessions, products }: {
  today: string
  workshops: Option[]
  sessions: AvailableSession[]
  products: StockItem[]
}) {
  const [operation, setOperation] = useState<Operation>('reservation')
  const [sessionId, setSessionId] = useState('')
  const [productId, setProductId] = useState('')
  const panelId = useId()
  const active = tasks.find(({ id }) => id === operation)!
  const selectedSession = sessions.find(({ id }) => String(id) === sessionId)
  const product = products.find(({ id }) => String(id) === productId) ?? products[0]

  return (
    <>
      <div className="unica-store-choices" role="group" aria-label="Choisir une action">
        {tasks.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={operation === id} aria-controls={panelId}
            onClick={() => setOperation(id)}>{label}</button>
        ))}
      </div>
      <section className="unica-store-panel" id={panelId} aria-labelledby={panelId + '-title'}>
        <h2 id={panelId + '-title'}>{active.label}</h2>
        {operation === 'reservation' && (
          <StoreForm key="reservation" operation="reservation" disabled={!sessions.length}
            submit={sessions.length ? 'Confirmer la réservation' : undefined}>
            {sessions.length ? <>
            <label>Date d’atelier
              <select name="session" required value={selectedSession ? sessionId : ''} onChange={(event) => setSessionId(event.target.value)}>
                <option value="">Choisir une date</option>
                {sessions.map(({ id, label, remaining }) => (
                  <option key={id} value={id}>{label} · {remaining} place(s)</option>
                ))}
              </select>
            </label>
            <div className="unica-store-row">
              <label>Prénom <input name="firstName" required maxLength={200} /></label>
              <label>Nom <input name="lastName" required maxLength={200} /></label>
            </div>
            <div className="unica-store-row">
              <label>E-mail <input name="email" type="email" required maxLength={254} /></label>
              <label>Téléphone (facultatif) <input name="phone" type="tel" maxLength={200} /></label>
            </div>
            <label>Participants
              <input name="participants" type="number" min="1" max={selectedSession?.remaining} step="1" defaultValue="1" required />
            </label>
            <p>Inscription en magasin. Le règlement reste à encaisser.</p>
            </> : <p>Aucune date à venir avec des places disponibles.</p>}
          </StoreForm>
        )}
        {operation === 'date' && (workshops.length ? (
          <StoreForm key="date" operation="date" submit="Publier dans le calendrier">
            <label>Atelier
              <select name="workshop" required defaultValue="">
                <option value="">Choisir un atelier</option>
                {workshops.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="unica-store-row">
              <label>Date <input name="day" type="date" min={today} required /></label>
              <label>Places <input name="capacity" type="number" min="1" max="2147483647" step="1" required /></label>
              <label>Début <input name="start" type="time" required /></label>
              <label>Fin <input name="end" type="time" required /></label>
            </div>
            <label>Lieu (facultatif) <input name="place" maxLength={200} /></label>
            <p>Horaires de Paris. La date publiée est visible sur le site.</p>
          </StoreForm>
        ) : <p>Publiez un atelier dans le back-office pour pouvoir ajouter une date.</p>)}
        {operation === 'stock' && (product ? (
          <StoreForm key="stock" operation="stock">
            <label>Produit
              <select name="product" value={product.id} onChange={(event) => setProductId(event.target.value)}>
                {products.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <p className="unica-store-stock"><strong>{product.stock}</strong> en rayon</p>
            <label>Quantité
              <input name="quantity" type="number" min="1" max="2147483647" step="1" defaultValue="1" required />
            </label>
            <div className="unica-store-row">
              <button className="unica-store-submit" type="submit" name="direction" value="add">+ Ajouter</button>
              <button className="unica-store-submit is-secondary" type="submit" name="direction" value="remove"
                disabled={product.stock === 0}>− Retirer</button>
            </div>
          </StoreForm>
        ) : <p>Aucun produit publié. Ajoutez une fiche dans le back-office.</p>)}
      </section>
    </>
  )
}
