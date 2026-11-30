import Link from 'next/link'
import { EditorialSections } from '@/components/EditorialContent'
import { getEditorial } from '@/lib/editorial'
import { formatEuros } from '@/lib/calendar'
import { pageMeta } from '@/lib/meta'
import { getPublishedProducts } from '@/lib/products'
import '@/styles/shop.css'

export const dynamic = 'force-dynamic'
export const metadata = pageMeta('Boutique Mosaic Kids', 'Découvrez les kits de mosaïque Mosaic Kids.')

export default async function ShopPage() {
  const [products, content] = await Promise.all([getPublishedProducts(), getEditorial('page-boutique')])
  return (
    <>
    <section className="wrap shop-page">
      <header className="shop-heading">
        <p className="eyebrow">{content.text('eyebrow')}</p>
        <h1>{content.text('title')}</h1>
        <p>{content.text('introduction')}</p>
      </header>
      {products.length ? (
        <ul className="shop-grid">
          {products.map((product) => (
            <li key={product.id}>
              <Link href={`/boutique/${product.slug}/`} className="shop-card">
                {product.photos[0] && <img src={product.photos[0].url} alt={product.photos[0].alt} loading="lazy" />}
                <div>
                  <h2>{product.title}</h2>
                  <p>{formatEuros(product.priceCents)}{product.stock === 0 ? ' · Épuisé' : ''}</p>
                  <p className="shop-card-description">{product.description}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="shop-empty">
          <h2>{content.text('emptyTitle')}</h2>
          <p>{content.text('emptyText')}</p>
          <Link href="/ateliers/pixel-kids/" className="text-link">Découvrir l’atelier Pixel Kids</Link>
        </div>
      )}
    </section>
    <EditorialSections sections={content.extraSections} />
    </>
  )
}
