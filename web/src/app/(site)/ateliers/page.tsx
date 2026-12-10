import { CompactAgenda } from '@/components/CompactAgenda'
import { WorkshopCatalogueContent } from '@/components/WorkshopCatalogueContent'
import { getPublicWorkshops, getCalendarSessions } from '@/lib/catalogue'
import '@/styles/agenda.css'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Les ateliers créatifs',
  'Découvrez les ateliers UNICA : Recolle-toi Meuf, Pixel Kids, Ma croix mes couleurs et Numéro de maison.',
)

export const dynamic = 'force-dynamic'

export default async function WorkshopsPage() {
  const [workshops, sessions, saved] = await Promise.all([
    getPublicWorkshops(), getCalendarSessions(), getEditorialData('page-ateliers'),
  ])
  return <WorkshopCatalogueContent saved={saved} workshops={workshops} agenda={<CompactAgenda sessions={sessions} />} />
}
