import Link from 'next/link'

export function StoreNavigation() {
  return (
    <div className="unica-nav-shortcuts">
      <Link className="unica-dashboard-nav" href="/admin/" prefetch={false}>Tableau de bord</Link>
      <Link className="unica-store-nav" href="/admin/magasin/">En magasin <span aria-hidden="true">↗</span></Link>
    </div>
  )
}
