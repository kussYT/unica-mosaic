import { EditorialSections } from '@/components/EditorialContent'
import { getEditorial } from '@/lib/editorial'
import { Gallery } from '@/components/Gallery'
import { getPublicRealisations } from '@/lib/realisations'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Créations sur mesure',
  'Découvrez les créations sur mesure en mosaïque UNICA, réalisées à partir de projets et de pièces existants.',
)

export const dynamic = 'force-dynamic'

export default async function WorksPage() {
  const [works, content] = await Promise.all([getPublicRealisations(), getEditorial('page-creations')])
  return (
    <div className="works-gallery-page">
      <header className="wrap works-heading">
        <h1>{content.text('title')}</h1>
        <p>{content.text('introduction')}</p>
        <a className="text-link" href="/contact/?sujet=Cr%C3%A9ation%20sur%20mesure#formulaire">{content.text('contactLink')}</a>
      </header>
      <Gallery works={works} />
      <EditorialSections sections={content.extraSections} />
      <div className="wrap works-contact">
        <a className="button" href="/contact/?sujet=Cr%C3%A9ation%20sur%20mesure#formulaire">
          {content.text('contactLink')}
        </a>
      </div>
    </div>
  )
}
