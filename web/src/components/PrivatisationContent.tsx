'use client'

import { Suspense } from 'react'

import { ContactForm } from '@/components/ContactForm'
import { SiteLink } from '@/components/SiteLink'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'
import { appliedCover } from '@/lib/cover-style'

const cards = [
  { subject: 'Anniversaire', title: 'anniversaireTitle', text: 'anniversaireText', photo: 'anniversairePhoto', placeholder: '/media/privatisation-anniversaire.svg' },
  { subject: 'Team building', title: 'teamTitle', text: 'teamText', photo: 'teamPhoto', placeholder: '/media/privatisation-team.svg' },
  { subject: 'Événement', title: 'evenementTitle', text: 'evenementText', photo: 'evenementPhoto', placeholder: '/media/privatisation-evenement.svg' },
  { subject: 'EVJF', title: 'evjfTitle', text: 'evjfText', photo: 'evjfPhoto', placeholder: '/media/privatisation-evjf.svg' },
] as const

export function PrivatisationContent({ saved, email, privateSend }: {
  saved: EditorialData
  email: string
  privateSend: boolean
}) {
  const content = useEditorial('page-privatisation', saved)
  const storedIntro = content.text('introduction')
  const introduction = privateSend
    ? 'Choisissez l’occasion, puis envoyez votre demande. Cela ne réserve pas une date : Marie vous répond.'
    : /envoyez/i.test(storedIntro)
      ? 'Choisissez l’occasion, puis préparez votre demande. Cela ne réserve pas une date : le message n’est pas envoyé automatiquement.'
      : storedIntro
  const cardAction = privateSend ? 'Envoyer ma demande' : 'Préparer ma demande'
  return (
    <section className="section wrap privatisation">
      <p className="eyebrow">{content.text('eyebrow')}</p>
      <h1>{content.text('title')}</h1>
      <p className="privatisation-intro">{introduction}</p>
      <ul className="privatisation-grid">
        {cards.map((card) => {
          const photo = content.image(card.photo)
          return (
            <li key={card.subject}>
              <SiteLink className="privatisation-card" href={`/privatisation/?sujet=${encodeURIComponent(card.subject)}#demande`}>
                {photo
                  ? <img src={photo.url} alt={photo.alt} style={appliedCover(photo)} />
                  : <img src={card.placeholder} alt="" />}
                <span>
                  <strong>{content.text(card.title)}</strong>
                  <em>{content.text(card.text)}</em>
                  <b>{cardAction}</b>
                </span>
              </SiteLink>
            </li>
          )
        })}
      </ul>
      <div id="demande" className="contact-panel">
        <h2>{content.text('formTitle')}</h2>
        <p className="contact-notice">
          {privateSend
            ? 'Le bouton envoie la demande à l’atelier. Cela ne réserve pas une date.'
            : 'Le bouton prépare la demande dans cette page. Le message n’est pas envoyé automatiquement.'}
        </p>
        <Suspense fallback={null}>
          <ContactForm email={email} privateSend={privateSend} />
        </Suspense>
      </div>
    </section>
  )
}
