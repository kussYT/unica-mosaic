import { WorkshopCalendar } from '@/components/WorkshopCalendar'
import { WorkshopCatalogueContent } from '@/components/WorkshopCatalogueContent'
import { resolveEditorial } from '@/data/editorial-content'
import { getPublicWorkshops, getCalendarSessions } from '@/lib/catalogue'
import '@/styles/agenda.css'
import '@/styles/calendar.css'
import { getEditorialData } from '@/lib/editorial'
import { readGiftShop } from '@/lib/gift-cards'
import { giftPreviewActive } from '@/lib/gift-preview'
import { getPayload } from 'payload'
import config from '@payload-config'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Les ateliers créatifs',
  'Découvrez les ateliers UNICA : Recolle-toi Meuf, Pixel Kids, Ma croix mes couleurs et Numéro de maison.',
)

export const dynamic = 'force-dynamic'

export default async function WorkshopsPage() {
  const preview = await giftPreviewActive()
  const [workshops, sessions, saved, homeSaved, giftShop] = await Promise.all([
    getPublicWorkshops(),
    getCalendarSessions(),
    getEditorialData('page-ateliers'),
    getEditorialData('page-accueil'),
    process.env.PAYLOAD_SECRET && process.env.DATABASE_URL
      ? getPayload({ config }).then((payload) => readGiftShop(payload)).catch(() => null)
      : Promise.resolve(null),
  ])
  const home = resolveEditorial('page-accueil', homeSaved)
  return (
    <WorkshopCatalogueContent
      saved={saved}
      workshops={workshops}
      sessions={sessions}
      giftNote={preview || giftShop?.enabled === true}
      agenda={(
        <WorkshopCalendar
          sessions={sessions}
          heading={{
            eyebrow: home.text('calendarEyebrow'),
            title: home.text('calendarTitle'),
            accent: home.text('calendarAccent'),
          }}
        />
      )}
    />
  )
}
