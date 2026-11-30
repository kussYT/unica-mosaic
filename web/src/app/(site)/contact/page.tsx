import { EditorialPhoto, EditorialSections } from '@/components/EditorialContent'
import { getEditorial } from '@/lib/editorial'
import { Suspense } from 'react'

import { ContactForm } from '@/components/ContactForm'
import { Photo } from '@/components/Photo'
import { site } from '@/data/site'
import { privateContactConfig } from '@/lib/private-contact'
import { pageMeta } from '@/lib/meta'

export const metadata = pageMeta(
  'Parlons de votre projet',
  'Une création sur mesure, un atelier ou un projet de groupe : préparez votre demande pour UNICA.',
)

export const dynamic = 'force-dynamic'

export default async function ContactPage() {
  const content = await getEditorial('page-contact')
  const photo = content.image('photo')
  const privateSend = Boolean(privateContactConfig())
  return (
    <>
    <section className="contact-section wrap">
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
    <EditorialSections sections={content.extraSections} />
    </>
  )
}
