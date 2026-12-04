import Link from 'next/link'

const operations = [
  { title: 'Calendrier des inscrits', description: 'Voir les sessions publiées du mois et les personnes inscrites.', href: '/admin/calendrier/' },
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

export function MarieDashboard() {
  return (
    <section className="unica-admin-home" aria-labelledby="unica-admin-title">
      <p className="unica-admin-eyebrow">UNICA MOSAÏQUE</p>
      <h1 id="unica-admin-title">L’atelier de Marie</h1>
      <Link className="unica-admin-primary" href="/admin/magasin/">
        Ouvrir le mode magasin <span aria-hidden="true">↗</span>
      </Link>
      <p>
        <Link href="/admin/calendrier/">Calendrier des inscrits <span aria-hidden="true">↗</span></Link>
      </p>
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
