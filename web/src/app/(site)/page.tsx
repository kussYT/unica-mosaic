import { getPayload } from 'payload'

import config from '@payload-config'
import { HomeContent } from '@/components/HomeContent'
import { getCalendarSessions, getPublicWorkshops } from '@/lib/catalogue'
import '@/styles/calendar.css'
import { getEditorialData } from '@/lib/editorial'
import { readGiftShop } from '@/lib/gift-cards'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'L’art de recoller les morceaux',
  'L’univers UNICA : des créations en mosaïque singulières, des projets sur mesure et des ateliers pour le plaisir de créer ensemble.',
)

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [workshops, sessions, saved, giftShop] = await Promise.all([
    getPublicWorkshops(),
    getCalendarSessions(),
    getEditorialData('page-accueil'),
    process.env.PAYLOAD_SECRET && process.env.DATABASE_URL
      ? getPayload({ config }).then((payload) => readGiftShop(payload)).catch(() => null)
      : Promise.resolve(null),
  ])
  return (
    <HomeContent
      saved={saved}
      workshops={workshops}
      sessions={sessions}
      giftHighlight={giftShop?.enabled === true && giftShop.homeHighlight === true}
    />
  )
}
