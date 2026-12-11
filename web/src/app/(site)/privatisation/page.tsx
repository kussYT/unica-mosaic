import { PrivatisationContent } from '@/components/PrivatisationContent'
import { site } from '@/data/site'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'
import { privateContactConfig } from '@/lib/private-contact'

export const metadata = pageMeta(
  'Privatisation',
  'Anniversaire, team building, événement ou EVJF : préparez une demande à l’atelier UNICA.',
)

export const dynamic = 'force-dynamic'

export default async function PrivatisationPage() {
  const saved = await getEditorialData('page-privatisation')
  return (
    <PrivatisationContent
      saved={saved}
      email={site.email}
      privateSend={Boolean(privateContactConfig())}
    />
  )
}
