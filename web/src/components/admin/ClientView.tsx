import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import type { AdminViewServerProps } from 'payload'

import { userRole } from '@/access/roles'
import { ReservationRows } from './ReservationRows'
import { ClientPaymentForm } from './ClientPaymentForm'

export async function ClientView({ payload, user, initPageResult }: AdminViewServerProps) {
  if (!user) redirect('/admin/login/')
  if (!userRole(user)) notFound()

  const match = initPageResult.req.pathname.match(/\/admin\/clients\/([1-9]\d*)\/?$/)
  if (!match) notFound()
  const id = Number(match[1])
  if (!Number.isSafeInteger(id) || id > 2_147_483_647) notFound()
  const access = { user, overrideAccess: false as const, collection: 'reservations' as const }
  const { docs: [client] } = await payload.find({ ...access, depth: 0, limit: 1, where: { id: { equals: id } } })
  if (!client) notFound()
  const history = await payload.find({
    ...access, depth: 2, limit: 50, sort: '-createdAt', context: { skipRemainingSeats: true },
    where: { email: { equals: client.email } },
  })

  return (
    <main className="unica-admin-home marie-client">
      <Link href="/admin/">← Tableau de bord</Link>
      <p className="unica-admin-eyebrow">FICHE CLIENT</p>
      <h1>{client.firstName} {client.lastName}</h1>
      <p><a href={client.email ? `mailto:${client.email}` : undefined}>{client.email || 'Pas d’e-mail'}</a>{client.phone && <> · <span>{client.phone}</span></>}</p>
      <ClientPaymentForm id={client.id} paidCents={client.paidCents} balanceCents={client.balanceCents} />
      <h2 className="unica-admin-dashboard-heading">Réservations ({history.totalDocs})</h2>
      <ReservationRows reservations={history.docs} showClient={false} />
      {history.hasNextPage && <Link href="/admin/collections/reservations/">Consulter le registre des réservations</Link>}
    </main>
  )
}
