'use client'

import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { previewGiftCardAction, type GiftCardActionResult } from './gift-card-actions'
import { runStoreAction, type StoreResult } from './store-actions'

const tasks = [
  { id: 'reservation', label: 'Inscrire un client', hint: 'Ajouter une réservation à une date existante.' },
  { id: 'date', label: 'Ajouter une date', hint: 'Ouvrir une nouvelle séance dans le calendrier.' },
  { id: 'stock', label: 'Ajuster le stock', hint: 'Enregistrer une vente ou un réassort de kits.' },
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

function GiftCardCodeField() {
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState<GiftCardActionResult>({})
  const [pending, setPending] = useState(false)
  return (
    <>
      <label className="unica-store-note">
        <input
          type="checkbox"
          checked={open}
          onChange={(event) => {
            setOpen(event.target.checked)
            setResult({})
          }}
        />{' '}
        J’ai une carte cadeau
      </label>
      {open && (
        <>
          <label>Code de la carte
            <input name="giftCardCode" required autoComplete="off" maxLength={80} />
          </label>
          <button
            className="unica-store-submit is-secondary"
            type="button"
            disabled={pending}
            onClick={async (event) => {
              const form = event.currentTarget.form
              if (!form) return
              setPending(true)
              setResult(await previewGiftCardAction({}, new FormData(form)))
              setPending(false)
            }}
          >
            {pending ? 'Vérification…' : 'Vérifier la carte'}
          </button>
          <div aria-live="polite">
            {result.success ? <p className="is-success">{result.success}</p> : null}
            {result.error ? <p className="is-error">{result.error}</p> : null}
          </div>
        </>
      )}
    </>
  )
}

export function StoreForms({ today, workshops, sessions, products, requestedAction, requestedSession }: {
  today: string
  requestedAction?: string
  requestedSession?: string
  workshops: Option[]
  sessions: AvailableSession[]
  products: StockItem[]
}) {
  const [operation, setOperation] = useState<Operation | null>(
    requestedSession ? 'reservation' : tasks.find(({ id }) => id === requestedAction)?.id ?? null,
  )
  const [sessionId, setSessionId] = useState(requestedSession ?? '')
  const [productId, setProductId] = useState('')
  const panelId = useId()
  const active = tasks.find(({ id }) => id === operation)
  const selectedSession = sessions.find(({ id }) => String(id) === sessionId)
  const product = products.find(({ id }) => String(id) === productId) ?? products[0]

  return (
    <>
      {!active ? (
        <div className="unica-store-choices" role="group" aria-label="Choisir une action">
          {tasks.map(({ id, label, hint }) => (
            <button key={id} type="button" onClick={() => setOperation(id)}>
              <span><strong>{label}</strong><small>{hint}</small></span><b aria-hidden="true">→</b>
            </button>
          ))}
        </div>
      ) : (
        <section className="unica-store-panel" id={panelId} aria-labelledby={panelId + '-title'}>
          <button className="unica-store-change" type="button" onClick={() => setOperation(null)}>← Choisir une autre action</button>
          <h2 id={panelId + '-title'}>{active.label}</h2>
          {operation === 'reservation' && (
            <StoreForm key="reservation" operation="reservation" disabled={!sessions.length}
              submit={selectedSession ? 'Confirmer la réservation' : undefined}>
              {sessions.length ? <>
                <label>Date d’atelier
                  <select name="session" required value={selectedSession ? sessionId : ''} onChange={(event) => setSessionId(event.target.value)}>
                    <option value="">Choisir une date</option>
                    {sessions.map(({ id, label, remaining }) => (
                      <option key={id} value={id}>{label} · {remaining} {remaining === 1 ? 'place' : 'places'}</option>
                    ))}
                  </select>
                </label>
                {selectedSession && <>
                <div className="unica-store-row">
                  <label>Prénom <input name="firstName" autoComplete="off" required maxLength={200} /></label>
                  <label>Nom (facultatif) <input name="lastName" autoComplete="off" maxLength={200} /></label>
                </div>
                <div className="unica-store-row">
                  <label>E-mail (facultatif) <input name="email" autoComplete="off" type="email" maxLength={254} /></label>
                  <label>Téléphone (facultatif) <input name="phone" autoComplete="off" type="tel" maxLength={200} /></label>
                </div>
                <label>Participants
                  <input name="participants" type="number" min="1" max={selectedSession.remaining} step="1" defaultValue="1" required />
                </label>
                <label>Déjà encaissé, en euros (facultatif) <input name="paid" inputMode="decimal" placeholder="15" /></label>
                <label>Bon cadeau, en euros (facultatif) <input name="gift" inputMode="decimal" placeholder="0" /></label>
                <label>Total à encaisser, en euros (facultatif) <input name="total" inputMode="decimal" placeholder="Laisser vide pour reprendre le tarif de l’atelier" /></label>
                <GiftCardCodeField />
                </>}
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
              <label className="unica-store-note"><input name="listed" type="checkbox" defaultChecked /> Afficher cette date sur le site</label>
              <p className="unica-store-note">Horaires de Paris. Décochez la case pour une privatisation : la date reste dans votre tableau de bord et n’apparaît pas aux visiteurs.</p>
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
                <button className="unica-store-submit" type="submit" name="direction" value="add">+ Réassort</button>
                <button className="unica-store-submit is-secondary" type="submit" name="direction" value="remove"
                  disabled={product.stock === 0}>− Vente ou retrait</button>
              </div>
            </StoreForm>
          ) : <p>Aucun produit publié. Ajoutez une fiche dans le back-office.</p>)}
        </section>
      )}
    </>
  )
}
