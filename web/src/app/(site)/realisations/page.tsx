import { CreationsContent } from '@/components/CreationsContent'
import { getPublicRealisations } from '@/lib/realisations'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Créations sur mesure',
  'Découvrez les créations sur mesure en mosaïque UNICA, réalisées à partir de projets et de pièces existants.',
)

export const dynamic = 'force-dynamic'

export default async function WorksPage() {
  const [works, saved] = await Promise.all([getPublicRealisations(), getEditorialData('page-creations')])
  return <CreationsContent saved={saved} works={works} />
}
