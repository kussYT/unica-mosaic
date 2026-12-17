import type { AdminViewServerProps } from 'payload'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'

import { userRole } from '@/access/roles'
import { parisToday } from '@/lib/calendar'
import { formatSessionWhen, getUpcomingSessions } from '@/lib/catalogue'
import { getProductStocks } from '@/lib/product-inventory'

import { StoreForms } from './StoreForms'

export async function StoreView({ payload, user, searchParams }: AdminViewServerProps) {
  if (!user) redirect('/admin/login/?redirect=%2Fadmin%2Fmagasin%2F')
  if (!userRole(user)) notFound()
  const [workshops, dates, products] = await Promise.all([
    payload.find({
      collection: 'workshops', user, overrideAccess: false, depth: 0, pagination: false,
      where: { _status: { equals: 'published' } }, sort: 'title', select: { title: true, slug: true },
    }),
    getUpcomingSessions(),
    payload.find({
      collection: 'products', user, overrideAccess: false, depth: 0, pagination: false,
      context: { skipProductStock: true },
      where: { _status: { equals: 'published' } }, sort: 'title', select: { title: true, stock: true },
    }),
  ])
  const stocks = await getProductStocks(payload, products.docs.map(({ id }) => id))
  const sessions = dates
    .flatMap(({ id, workshopTitle, startsAt, endsAt, remainingSeats, priceCents }) => (
      remainingSeats != null && remainingSeats > 0
        ? [{ id, label: `${workshopTitle} · ${formatSessionWhen(startsAt, endsAt)}`, remaining: remainingSeats, priceCents, workshopTitle }]
        : []
    ))
  return (
    <main className="unica-store">
      <header className="unica-store-header">
        <Link href="/admin/" className="unica-store-brand">
          <img src="/images/logo-unica-h.svg" alt="UNICA Mosaïque" width="770" height="225" />
        </Link>
        <Link href="/admin/" className="unica-store-back">← Tableau de bord</Link>
      </header>
      <div className="unica-store-body">
        <h1>En magasin</h1>
        <StoreForms
          today={parisToday().key}
          requestedAction={typeof searchParams?.action === 'string' ? searchParams.action : undefined}
          requestedSession={typeof searchParams?.session === 'string' ? searchParams.session : undefined}
          workshops={workshops.docs.map(({ id, title, slug }) => ({ id, label: slug === 'recolle-toi-meuf' ? 'Recolle-toi Meuf' : title }))}
          sessions={sessions}
          products={products.docs.map(({ id, title, stock }) => ({ id, label: title, stock: stocks.get(id) ?? stock }))}
        />
      </div>
    </main>
  )
}
