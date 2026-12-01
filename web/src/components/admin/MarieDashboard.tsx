import Link from 'next/link'
import type { AdminViewServerProps } from 'payload'

import { userRole } from '@/access/roles'
import { formatSessionWhen } from '@/lib/catalogue'
import { getRemainingSeatsBySessionIds } from '@/lib/availability'
import { ReservationRows } from './ReservationRows'

const operations = [
  { title: 'Ateliers et tarifs', description: 'Modifier une fiche, un prix ou un acompte.', href: '/admin/collections/workshops' },
  { title: 'Dates et places', description: 'Ajouter une date ou ajuster sa capacité.', href: '/admin/collections/sessions' },
  { title: 'Réservations', description: 'Voir les inscriptions, les acomptes et les soldes.', href: '/admin/collections/reservations' },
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
  const upcoming = { greater_than_equal: new Date().toISOString() }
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
  return (
    <section className="unica-admin-home" aria-labelledby="unica-admin-title">
      <header className="marie-dashboard-hero">
        <div>
          <p className="unica-admin-eyebrow">UNICA MOSAÏQUE</p>
          <h1 id="unica-admin-title">L’atelier de Marie</h1>
          <p>Les prochaines dates et les réservations, d’un coup d’œil.</p>
        </div>
        <Link className="unica-admin-primary" href="/admin/magasin/">
          Ouvrir le mode magasin <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <dl className="marie-dashboard-totals">
        <div><dt>Dates à venir</dt><dd>{dates.totalDocs}</dd></div>
        <div><dt>Réservations enregistrées</dt><dd>{bookings.totalDocs}</dd></div>
        <div><dt>Soldes à encaisser pour les dates à venir</dt><dd>{toCollect.totalDocs}</dd></div>
      </dl>
      <div className="marie-dashboard-panels">
        <section>
          <div className="marie-panel-heading">
            <h2>Prochaines dates</h2>
            <Link href="/admin/magasin/?action=date">Ajouter une date</Link>
          </div>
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
                    <small>{places === 0 ? 'Complet' : places == null ? 'Capacité à renseigner' : `${places} / ${date.capacity} places libres`}</small>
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
