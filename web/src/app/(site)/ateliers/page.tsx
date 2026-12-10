import { CompactAgenda } from '@/components/CompactAgenda'
import { WorkshopCatalogueContent } from '@/components/WorkshopCatalogueContent'
import { getPublicWorkshops, getCalendarSessions } from '@/lib/catalogue'
import { getPaymentSettings } from '@/lib/payment-settings'
import '@/styles/agenda.css'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'
import { getPayload } from 'payload'
import config from '@payload-config'

export const metadata = pageMeta(
  'Les ateliers créatifs',
  'Découvrez les ateliers UNICA : Recolle-toi Meuf, Pixel Kids, Ma croix mes couleurs et Numéro de maison.',
)

export const dynamic = 'force-dynamic'

export default async function WorkshopsPage() {
  const payload = await getPayload({ config })
  const [workshops, sessions, saved, settings] = await Promise.all([
    getPublicWorkshops(), getCalendarSessions(), getEditorialData('page-ateliers'), getPaymentSettings(payload),
  ])
  return <WorkshopCatalogueContent saved={saved} workshops={workshops} sessions={sessions} agenda={<CompactAgenda sessions={sessions} showDeposit={settings.depositEnabled} />} />
}
