import Link from 'next/link'

export function StoreNavigation() {
  return <Link className="unica-store-nav" href="/admin/magasin/">En magasin <span aria-hidden="true">↗</span></Link>
}
