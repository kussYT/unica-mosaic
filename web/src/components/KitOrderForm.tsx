'use client'

import { useMemo, useState, type FormEvent } from 'react'

import { formatEuros } from '@/lib/calendar'

export function KitOrderForm({
  productId,
  title,
  priceCents,
  stock,
}: {
  productId: number
  title: string
  priceCents: number
  stock: number
}) {
  const [quantity, setQuantity] = useState(1)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const total = useMemo(() => priceCents * quantity, [priceCents, quantity])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const response = await fetch('/api/boutique/checkout/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ productId, quantity, firstName, lastName, email, phone }),
      })
      const data = (await response.json()) as { url?: string; error?: string }
      if (!response.ok || !data.url) throw new Error(data.error || 'Le paiement n’a pas pu démarrer.')
      window.location.href = data.url
    } catch (err) {
      setPending(false)
      setError(err instanceof Error ? err.message : 'Le paiement n’a pas pu démarrer.')
    }
  }

  return (
    <form className="shop-order" onSubmit={onSubmit}>
      <p className="shop-note">
        Paiement intégral de {title} : {formatEuros(priceCents)} par kit, soit {formatEuros(total)} pour cette commande.
        Pas d’acompte. Remise à confirmer avec l’atelier. Aucun montant de livraison n’est ajouté.
      </p>
      <label>
        Quantité
        <input
          name="quantity"
          type="number"
          min={1}
          max={stock}
          step={1}
          required
          value={quantity}
          onChange={(event) => setQuantity(Number(event.target.value))}
        />
      </label>
      <label>
        Prénom
        <input name="firstName" autoComplete="given-name" required maxLength={80} value={firstName} onChange={(event) => setFirstName(event.target.value)} />
      </label>
      <label>
        Nom
        <input name="lastName" autoComplete="family-name" required maxLength={80} value={lastName} onChange={(event) => setLastName(event.target.value)} />
      </label>
      <label>
        E-mail
        <input name="email" type="email" autoComplete="email" required maxLength={200} value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>
        Téléphone
        <input name="phone" type="tel" autoComplete="tel" required minLength={8} maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} />
      </label>
      {error ? <p className="shop-order-error" role="alert">{error}</p> : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? 'Redirection vers le paiement…' : `Payer ${formatEuros(total)}`}
      </button>
    </form>
  )
}
