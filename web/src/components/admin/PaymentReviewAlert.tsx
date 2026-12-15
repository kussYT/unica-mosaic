import { getPayload, type Payload } from 'payload'

import config from '@payload-config'

const loadReviews = async (payload: Payload) => {
  const found = await payload.find({
    collection: 'reservations',
    depth: 0,
    limit: 20,
    overrideAccess: true,
    sort: '-updatedAt',
    where: { paymentStatus: { equals: 'exception' } },
  })
  return found.docs.map((doc) => ({
    id: doc.id,
    label: `${doc.firstName || 'Prénom'} ${doc.lastName || ''}`.trim() + ` — référence ${doc.id}`,
  }))
}

export async function PaymentReviewAlert({ payload: given }: { payload?: Payload } = {}) {
  const payload = given || await getPayload({ config })
  const items = await loadReviews(payload)
  if (!items.length) return null
  return (
    <div className="marie-review-alert" role="alert">
      <strong>Paiement à vérifier.</strong>
      <p>
        Un paiement en ligne a été signalé, mais la place n’est pas confirmée. L’argent n’est pas marqué comme encaissé.
        Ouvrez la fiche. Ne relancez pas un second paiement pour la même tentative.
      </p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <a href={`/admin/collections/reservations/${item.id}/`}>{item.label}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}

export async function PaymentReviewBanner({
  id,
  payload,
}: {
  id?: string | number | null
  payload?: Payload
}) {
  if (id == null || !payload) return null
  const doc = await payload.findByID({
    collection: 'reservations',
    id,
    depth: 0,
    overrideAccess: true,
  }).catch(() => null)
  if (!doc || doc.paymentStatus !== 'exception') return null
  return (
    <div className="marie-review-alert" role="alert">
      <strong>Paiement à vérifier.</strong>
      <p>
        Cette tentative n’est pas confirmée. L’argent n’est pas marqué comme encaissé. Ne demandez pas un second paiement.
      </p>
    </div>
  )
}

