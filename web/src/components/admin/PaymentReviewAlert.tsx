import { getPayload, type Payload } from 'payload'

import config from '@payload-config'
import { showsCollectedUnconfirmed } from '@/lib/payment-review'

const loadReviews = async (payload: Payload) => {
  const found = await payload.find({
    collection: 'reservations',
    depth: 0,
    limit: 50,
    overrideAccess: true,
    sort: '-updatedAt',
    where: {
      or: [
        { paymentStatus: { equals: 'exception' } },
        {
          and: [
            { status: { equals: 'held' } },
            { stripePaymentIntentId: { exists: true } },
          ],
        },
      ],
    },
  })
  return found.docs.filter((doc) => showsCollectedUnconfirmed(doc)).map((doc) => ({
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
      <strong>Paiement encaissé, réservation non confirmée.</strong>
      <p>
        Un paiement en ligne est arrivé, mais la réservation n’est pas confirmée. Ouvrez la fiche et traitez-la à la main.
        Ne relancez pas un second paiement pour la même tentative.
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
  if (!doc || !showsCollectedUnconfirmed(doc)) return null
  return (
    <div className="marie-review-alert" role="alert">
      <strong>Paiement encaissé, réservation non confirmée.</strong>
      <p>
        Cette réservation n’est pas confirmée. Traitez-la à la main. Ne demandez pas un second paiement.
      </p>
    </div>
  )
}

