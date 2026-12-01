import { ShopContent } from '@/components/ShopContent'
import { getPublishedProducts } from '@/lib/products'
import '@/styles/shop.css'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'

export const dynamic = 'force-dynamic'
export const metadata = pageMeta('Boutique Mosaic Kids', 'Découvrez les kits de mosaïque Mosaic Kids.')

export default async function ShopPage() {
  const [products, saved] = await Promise.all([getPublishedProducts(), getEditorialData('page-boutique')])
  return <ShopContent saved={saved} products={products} />
}
