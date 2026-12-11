'use client'

import { Suspense } from 'react'

import { ContactForm } from '@/components/ContactForm'
import { SiteLink } from '@/components/SiteLink'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'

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
  return (
    <section className="section wrap privatisation">
      <p className="eyebrow">{content.text('eyebrow')}</p>
      <h1>{content.text('title')}</h1>
      <p className="privatisation-intro">{content.text('introduction')}</p>
      <ul className="privatisation-grid">
        {cards.map((card) => {
          const photo = content.image(card.photo)
          return (
            <li key={card.subject}>
              <SiteLink className="privatisation-card" href={`/privatisation/?sujet=${encodeURIComponent(card.subject)}#demande`}>
                {photo
                  ? <img src={photo.url} alt={photo.alt} />
                  : <img src={card.placeholder} alt="" />}
                <span>
                  <strong>{content.text(card.title)}</strong>
                  <em>{content.text(card.text)}</em>
                  <b>Faire une demande</b>
                </span>
              </SiteLink>
            </li>
          )
        })}
      </ul>
      <div id="demande" className="contact-panel">
        <h2>{content.text('formTitle')}</h2>
        <Suspense fallback={null}>
          <ContactForm email={email} privateSend={privateSend} />
        </Suspense>
      </div>
    </section>
  )
}
