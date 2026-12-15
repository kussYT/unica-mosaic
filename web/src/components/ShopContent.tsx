'use client'

import Link from 'next/link'
import { EditorialSections } from '@/components/EditorialContent'
import { formatEuros } from '@/lib/calendar'
import type { getPublishedProducts } from '@/lib/products'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'
import { appliedCover } from '@/lib/cover-style'

export function ShopContent({ saved, products }: { saved: EditorialData; products: Awaited<ReturnType<typeof getPublishedProducts>> }) {
  const content = useEditorial('page-boutique', saved)
  return (
    <>
    <section className="wrap shop-page">
      <header data-preview-section="page-boutique-0" className="shop-heading">
        <p className="eyebrow">{content.text('eyebrow')}</p>
        <h1>{content.text('title')}</h1>
        <p>{content.text('introduction')}</p>
      </header>
      {products.length ? (
        <ul className="shop-grid">
          {products.map((product) => (
            <li key={product.id}>
              <Link href={`/boutique/${product.slug}/`} className="shop-card">
                {product.photos[0] && <img src={product.photos[0].url} alt={product.photos[0].alt} loading="lazy" style={appliedCover(product.photos[0])} />}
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
    <EditorialSections sections={content.extraSections} preview="page-boutique" />
    </>
  )
}
