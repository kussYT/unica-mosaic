import Link from 'next/link'
import type { AdminViewServerProps } from 'payload'

import { userRole } from '@/access/roles'
import { DashboardMenu } from './DashboardMenu'
import { RegistrantsCalendar } from './RegistrantsCalendar'
import { PaymentReviewAlert } from './PaymentReviewAlert'
import { ReservationRows } from './ReservationRows'

const actions = [
  { title: 'Ajouter une réalisation', href: '/admin/collections/realisations/create', tone: 'blush' },
  { title: 'Ajouter une réservation', href: '/admin/magasin/?action=reservation', tone: 'yellow' },
  { title: 'Créer un atelier', href: '/admin/collections/workshops/create', tone: 'mint' },
  { title: 'Modes de règlement', href: '/admin/globals/reglages-reservation', tone: 'blush' },
  { title: 'Cours de mosaïque', href: '/admin/globals/page-cours', tone: 'mint' },
]

export async function MarieDashboard({ payload, user, searchParams }: AdminViewServerProps) {
  if (!user || !userRole(user)) return null
  const access = { user, overrideAccess: false as const }
  const now = new Date()
  const bookings = await payload.find({
    ...access, collection: 'reservations', depth: 2, limit: 6, sort: '-createdAt',
    context: { skipRemainingSeats: true },
  })
  const today = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full' }).format(now)
  return (
    <section className="unica-admin-home marie-dashboard" aria-labelledby="unica-admin-title">
      <DashboardMenu />
      <PaymentReviewAlert payload={payload} />
      <header className="marie-dashboard-hero">
        <div>
          <p className="marie-dashboard-today"><time dateTime={now.toISOString()}>{today}</time></p>
          <h1 id="unica-admin-title">L’atelier de Marie</h1>
        </div>
        <Link className="unica-admin-primary" href="/admin/magasin/">
          En magasin <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <ul className="unica-admin-grid marie-actions">
        {actions.map(({ title, href, tone }) => (
          <li key={href} className={`unica-admin-card tone-${tone}`}>
            <Link href={href}>{title}</Link>
          </li>
        ))}
      </ul>
      <RegistrantsCalendar payload={payload} user={user} searchParams={searchParams} embedded />
      <section>
        <div className="marie-panel-heading">
          <h2>Dernières réservations</h2>
          <Link href="/admin/collections/reservations/">Tout voir</Link>
        </div>
        <ReservationRows reservations={bookings.docs} />
      </section>
    </section>
  )
}
