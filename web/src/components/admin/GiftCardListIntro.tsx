import type { BeforeListTableServerProps } from 'payload'
import Link from 'next/link'

import { userRole } from '@/access/roles'

import { GiftCardCreateForms } from './GiftCardCreateForms'

export async function GiftCardListIntro({ payload, user }: BeforeListTableServerProps) {
  if (!userRole(user)) return null
  const [workshops, failed] = await Promise.all([
    payload.find({
      collection: 'workshops',
      user,
      overrideAccess: false,
      depth: 0,
      limit: 100,
      where: { _status: { equals: 'published' } },
      sort: 'title',
      select: { title: true },
    }),
    (payload as unknown as {
      find: (args: Record<string, unknown>) => Promise<{ docs: { id: number; code?: string | null }[] }>
    }).find({
      collection: 'gift-cards',
      user,
      overrideAccess: false,
      depth: 0,
      limit: 20,
      where: { 'deliveries.status': { equals: 'failed' } },
      sort: '-updatedAt',
    }).catch(() => ({ docs: [] as { id: number; code?: string | null }[] })),
  ])

  return (
    <section className="unica-store-panel" style={{ marginBottom: '1.5rem' }}>
      <p>
        <Link href="/admin/globals/gift-shop">Réglages de la vente</Link>
        {' · vente publique éteinte tant que la case n’est pas cochée.'}
      </p>
      <h2>Échecs d’envoi</h2>
      {failed.docs.length ? (
        <ul>
          {failed.docs.map((card) => (
            <li key={card.id}>
              <Link href={`/admin/collections/gift-cards/${card.id}`}>{card.code || `Carte ${card.id}`}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucun échec d’envoi enregistré.</p>
      )}
      <GiftCardCreateForms workshops={workshops.docs.map(({ id, title }) => ({ id, label: title }))} />
    </section>
  )
}
