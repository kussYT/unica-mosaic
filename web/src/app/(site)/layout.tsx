import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { preload } from 'react-dom'
import montserrat400 from '@fontsource/montserrat/files/montserrat-latin-400-normal.woff2'
import montserrat600 from '@fontsource/montserrat/files/montserrat-latin-600-normal.woff2'
import cormorant500 from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2'
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-600.css'
import '@fontsource/montserrat/latin-700.css'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import '../../../../src/styles/global.css'
import '@/styles/editorial.css'
import '@/styles/activity.css'

import { getPayload } from 'payload'

import config from '@payload-config'
import { getEditorialData } from '@/lib/editorial'
import { readGiftShop } from '@/lib/gift-cards'
import { giftPreviewActive } from '@/lib/gift-preview'
import { GiftPreviewQueryProvider } from '@/components/SiteLink'
import { SiteFrame } from '@/components/SiteFrame'

export const viewport: Viewport = {
  themeColor: '#F4E2DA',
}

export const dynamic = 'force-dynamic'

const publicSiteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'http://127.0.0.1:3000'

export const metadata: Metadata = {
  metadataBase: new URL(publicSiteUrl),
  title: { default: 'UNICA Mosaïque', template: '%s — UNICA Mosaïque' },
  description:
    'L’univers UNICA : des créations en mosaïque singulières, des projets sur mesure et des ateliers pour le plaisir de créer ensemble.',
  robots: { index: true, follow: true },
  icons: {
    icon: [{ url: '/images/pictogramme-unica.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/images/pictogramme-unica.png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'fr_FR',
    siteName: 'UNICA',
    images: [{ url: '/images/pictogramme-unica.png', alt: 'Pictogramme UNICA' }],
  },
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  preload(montserrat400, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  preload(montserrat600, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  preload(cormorant500, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  const savedNavigation = await getEditorialData('navigation')
  const pending = { shop: false, lessons: false }
  const giftPreview = await giftPreviewActive()
  let giftCards = giftPreview
  if (process.env.PAYLOAD_SECRET && process.env.DATABASE_URL) {
    try {
      const payload = await getPayload({ config })
      const [lessons, products, giftShop] = await Promise.all([
        payload.findGlobal({ slug: 'page-cours', depth: 0 }),
        payload.find({ collection: 'products', draft: false, depth: 0, limit: 1 }),
        readGiftShop(payload),
      ])
      pending.lessons = lessons.published !== true
      pending.shop = products.totalDocs === 0
      giftCards = giftCards || giftShop.enabled
    } catch {
      // Le menu reste sans mention tant que l’état n’est pas lu.
    }
  }
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var home=location.pathname==='/'||location.pathname==='';document.documentElement.classList.toggle('is-home',home);if(!home)return;if(location.hash||new URLSearchParams(location.search).has('apercu')||new URLSearchParams(location.search).get('cadeaux')==='1'){document.documentElement.classList.add('intro-seen');return;}var nav=performance.getEntriesByType('navigation')[0];var type=nav&&nav.type;var play=type==='reload';if(!play&&type!=='back_forward'){try{play=!document.referrer||new URL(document.referrer).origin!==location.origin;}catch(e){play=true;}}if(!play)document.documentElement.classList.add('intro-seen');})();",
          }}
        />
      </head>
      <body>
        <GiftPreviewQueryProvider preserve={giftPreview}>
          <SiteFrame savedNavigation={savedNavigation} pending={pending} giftCards={giftCards}>{children}</SiteFrame>
        </GiftPreviewQueryProvider>
      </body>
    </html>
  )
}
