'use client'

import { EditorialSections } from '@/components/EditorialContent'
import { Gallery } from '@/components/Gallery'
import { SiteLink } from '@/components/SiteLink'
import type { GalleryImage } from '@/lib/realisations'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'

export function CreationsContent({ saved, works }: { saved: EditorialData; works: GalleryImage[] }) {
  const content = useEditorial('page-creations', saved)
  return (
    <div className="works-gallery-page">
      <header data-preview-section="page-creations-0" className="wrap works-heading">
        <h1>{content.text('title')}</h1>
        <p>{content.text('introduction')}</p>
        <SiteLink className="text-link" href="/contact/?sujet=Cr%C3%A9ation%20sur%20mesure#formulaire">{content.text('contactLink')}</SiteLink>
      </header>
      {works.length > 0 ? <Gallery works={works} /> : (
        <p className="wrap">Les créations publiées par l’atelier apparaîtront ici.</p>
      )}
      <EditorialSections sections={content.extraSections} preview="page-creations" />
      <div className="wrap works-contact">
        <SiteLink className="button" href="/contact/?sujet=Cr%C3%A9ation%20sur%20mesure#formulaire">
          {content.text('contactLink')}
        </SiteLink>
      </div>
    </div>
  )
}
