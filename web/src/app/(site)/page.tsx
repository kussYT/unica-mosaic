import { HomeContent } from '@/components/HomeContent'
import { getCalendarSessions, getPublicWorkshops } from '@/lib/catalogue'
import { stripeConfigured } from '@/lib/stripe'
import '@/styles/calendar.css'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'L’art de recoller les morceaux',
  'L’univers UNICA : des créations en mosaïque singulières, des projets sur mesure et des ateliers pour le plaisir de créer ensemble.',
)

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [workshops, sessions, saved] = await Promise.all([
    getPublicWorkshops(), getCalendarSessions(), getEditorialData('page-accueil'),
  ])
  return <HomeContent saved={saved} workshops={workshops} sessions={sessions} checkoutAvailable={stripeConfigured()} />
}
