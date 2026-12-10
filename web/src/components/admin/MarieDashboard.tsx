import Link from 'next/link'
import type { CSSProperties } from 'react'
import type { AdminViewServerProps } from 'payload'

import { userRole } from '@/access/roles'
import { formatSessionWhen } from '@/lib/catalogue'
import { getRemainingSeatsBySessionIds } from '@/lib/availability'
import { DashboardMenu } from './DashboardMenu'
import { ReservationRows } from './ReservationRows'

const operations = [
  { title: 'Calendrier des inscrits', description: 'Voir les sessions publiées du mois et les personnes inscrites.', href: '/admin/calendrier/' },
  { title: 'Ateliers et tarifs', description: 'Modifier une fiche ou un tarif. Laisser l’acompte à 0.', href: '/admin/collections/workshops' },
  { title: 'Dates et places', description: 'Ajouter une date ou ajuster sa capacité.', href: '/admin/collections/sessions' },
  { title: 'Réservations', description: 'Voir les inscriptions, les paiements et les soldes encore dus.', href: '/admin/collections/reservations' },
  { title: 'Modes de règlement', description: 'Intégralité en ligne ouverte. Acompte et paiement sur place fermés tant qu’ils ne sont pas cochés.', href: '/admin/globals/reglages-reservation' },
  { title: 'Cours de mosaïque', description: 'Préparer le texte, les photos et les tarifs. La page reste vide tant qu’elle n’est pas affichée.', href: '/admin/globals/page-cours' },
  { title: 'Réalisations', description: 'Ajouter des photos, changer leur ordre et publier une œuvre.', href: '/admin/collections/realisations', create: 'Ajouter une réalisation' },
  { title: 'Kits Mosaic Kids', description: 'Modifier les fiches, les photos et les prix de la boutique.', href: '/admin/collections/products' },
  { title: 'Médias', description: 'Importer une photo ou une vidéo et renseigner son texte alternatif.', href: '/admin/collections/media' },
]

const pages = [
  { title: 'Accueil', description: 'Ouverture, cartes, calendrier et présentation de Marie.', href: '/admin/globals/page-accueil' },
  { title: 'Page Ateliers', description: 'Présentation, déroulement et questions fréquentes.', href: '/admin/globals/page-ateliers' },
  { title: 'Page Créations', description: 'Introduction et lien de contact.', href: '/admin/globals/page-creations' },
  { title: 'Page Boutique', description: 'Présentation des kits Mosaic Kids.', href: '/admin/globals/page-boutique' },
  { title: 'Page Contact', description: 'Accueil du formulaire, photo et légende.', href: '/admin/globals/page-contact' },
  { title: 'Menu et pied de page', description: 'Intitulés des liens et signature.', href: '/admin/globals/navigation' },
]

export async function MarieDashboard({ payload, user }: AdminViewServerProps) {
  if (!user || !userRole(user)) return null
  const access = { user, overrideAccess: false as const }
  const now = new Date()
  const upcoming = { greater_than_equal: now.toISOString() }
  const [dates, bookings, toCollect] = await Promise.all([
    payload.find({ ...access, collection: 'sessions', depth: 1, limit: 5, sort: 'startsAt',
      context: { skipRemainingSeats: true },
      where: { startsAt: upcoming, _status: { equals: 'published' }, state: { not_equals: 'cancelled' } },
    }),
    payload.find({ ...access, collection: 'reservations', depth: 2, limit: 6, sort: '-createdAt',
      context: { skipRemainingSeats: true },
    }),
    payload.count({ ...access, collection: 'reservations',
      where: { status: { equals: 'confirmed' }, balanceCents: { greater_than: 0 }, 'session.startsAt': upcoming, 'session.state': { not_equals: 'cancelled' } },
    }),
  ])
  const seats = await getRemainingSeatsBySessionIds(payload, dates.docs.map(({ id }) => id))
  const nextDate = dates.docs[0]
  const capacity = nextDate?.capacity ?? 0
  const available = nextDate ? seats.get(String(nextDate.id)) : null
  const today = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full' }).format(now)
  return (
    <section className="unica-admin-home marie-dashboard" aria-labelledby="unica-admin-title">
      <DashboardMenu />
      <header className="marie-dashboard-hero">
        <div>
          <p className="marie-dashboard-today"><time dateTime={now.toISOString()}>{today}</time></p>
          <h1 id="unica-admin-title">L’atelier de Marie</h1>
        </div>
        <Link className="unica-admin-primary" href="/admin/magasin/">
          En magasin <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <dl className="marie-dashboard-totals">
        <div className="marie-metric marie-metric--calendar">
          <dt>Dates à venir</dt><dd>{dates.totalDocs}</dd>
        </div>
        <div className="marie-metric marie-metric--bookings">
          <dt>Réservations enregistrées</dt><dd>{bookings.totalDocs}</dd>
        </div>
        <div className="marie-metric marie-metric--balance">
          <dt>Soldes à encaisser</dt><dd>{toCollect.totalDocs}</dd><small>Sur les prochaines dates</small>
        </div>
      </dl>
      <div className="marie-dashboard-panels">
        <section>
          <div className="marie-panel-heading">
            <h2>Prochaines dates</h2>
            <Link href="/admin/magasin/?action=date">Ajouter une date</Link>
          </div>
          {capacity > 0 && available != null && (
            <div className="marie-next-capacity">
              <span className="marie-capacity-ring" aria-hidden="true"
                style={{ '--seats-free': `${Math.min(100, available / capacity * 100)}%` } as CSSProperties} />
              <div><strong>{available} / {capacity}</strong><span>Places libres à la prochaine date</span></div>
            </div>
          )}
          {!dates.docs.length && <p>Aucune date à venir.</p>}
          <ul className="marie-dashboard-dates">
            {dates.docs.map((date) => {
              const workshop = typeof date.workshop === 'object' ? date.workshop : null
              const places = seats.get(String(date.id))
              return (
                <li key={date.id}>
                  <div>
                    <time dateTime={date.startsAt}>{formatSessionWhen(date.startsAt, date.endsAt)}</time>
                    <Link href={`/admin/collections/sessions/${date.id}/`}>{workshop?.title ?? 'Atelier'}</Link>
                    <small>{places === 0 ? 'Complet' : places == null ? 'Capacité à renseigner' : `${places} / ${date.capacity} ${places === 1 ? 'place libre' : 'places libres'}`}</small>
                  </div>
                  {places != null && places > 0 && <Link className="marie-inline-action" href={`/admin/magasin/?session=${date.id}`}>Inscrire</Link>}
                </li>
              )
            })}
          </ul>
        </section>
        <section>
          <div className="marie-panel-heading">
            <h2>Dernières réservations</h2>
            <Link href="/admin/collections/reservations/">Tout voir</Link>
          </div>
          <ReservationRows reservations={bookings.docs} />
        </section>
      </div>
      <h2 className="unica-admin-dashboard-heading">Pages du site</h2>
      <ul className="unica-admin-grid">
        {pages.map(({ title, description, href }) => (
          <li key={href} className="unica-admin-card">
            <h3><Link href={href}>{title}</Link></h3>
            <p>{description}</p>
          </li>
        ))}
      </ul>
      <h2 className="unica-admin-dashboard-heading">Fiches, inscriptions et médias</h2>
      <ul className="unica-admin-grid">
        {operations.map(({ title, description, href, create }) => (
          <li key={href} className="unica-admin-card">
            <h3><Link href={href}>{title}</Link></h3>
            <p>{description}</p>
            {create && <Link href={href + '/create'}>{create} <span aria-hidden="true">↗</span></Link>}
          </li>
        ))}
      </ul>
    </section>
  )
}
