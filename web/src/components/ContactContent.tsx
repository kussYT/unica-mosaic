'use client'

import { EditorialPhoto, EditorialSections } from '@/components/EditorialContent'
import { Suspense } from 'react'

import { ContactForm } from '@/components/ContactForm'
import { Photo } from '@/components/Photo'
import { site } from '@/data/site'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'

export function ContactContent({ saved, privateSend }: { saved: EditorialData; privateSend: boolean }) {
  const content = useEditorial('page-contact', saved)
  const photo = content.image('photo')
  return (
    <>
    <section data-preview-section="page-contact-0" className="contact-section wrap">
      <div className="contact-copy">
        <p className="eyebrow">{content.text('eyebrow')}</p>
        <h1>
          {content.text('title')}
          <br />
          <em>{content.text('accent')}</em>
        </h1>
        <p>
          {content.text('introduction')}
        </p>
      </div>
      <div id="formulaire" className="contact-panel">
        <h2>{content.text('formTitle')}</h2>
        <p className="contact-notice">
          {privateSend
            ? 'Vous pouvez envoyer une demande d’atelier privé directement depuis cette page.'
            : site.email
            ? 'Ce formulaire prépare un e-mail à envoyer depuis votre messagerie.'
            : 'La prise de contact en ligne arrive bientôt. Vous pouvez déjà préparer et télécharger votre demande. Aucun message ne sera envoyé.'}
        </p>
        <Suspense fallback={null}>
          <ContactForm email={site.email} privateSend={privateSend} />
        </Suspense>
        <noscript>
          <p>Activez JavaScript pour préparer votre demande dans cette version de travail.</p>
        </noscript>
      </div>
      <div className="contact-photo">
        {photo ? <EditorialPhoto photo={photo} />
          : <Photo name="atelier-mains" alt="Une création en mosaïque prend forme, tesselle après tesselle." />}
        <span className="photo-caption">{content.text('caption')}</span>
      </div>
    </section>
    <EditorialSections sections={content.extraSections} preview="page-contact" />
    </>
  )
}
