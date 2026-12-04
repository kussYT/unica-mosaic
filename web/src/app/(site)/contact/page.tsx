import { ContactContent } from '@/components/ContactContent'
import { privateContactConfig } from '@/lib/private-contact'
import { getEditorialData } from '@/lib/editorial'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Parlons de votre projet',
  'Une création sur mesure, un atelier ou un projet de groupe : préparez votre demande pour UNICA.',
)

export const dynamic = 'force-dynamic'

export default async function ContactPage() {
  const saved = await getEditorialData('page-contact')
  return <ContactContent saved={saved} privateSend={Boolean(privateContactConfig())} />
}
