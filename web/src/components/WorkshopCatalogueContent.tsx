'use client'

import { EditorialLines, EditorialPhoto, EditorialSections } from '@/components/EditorialContent'
import { ArrowDown, ArrowRight } from '@/components/Icons'
import { CallToAction } from '@/components/CallToAction'
import { Photo } from '@/components/Photo'
import { SiteLink } from '@/components/SiteLink'
import { GiftAtelierNote } from '@/components/GiftAtelierNote'
import { WorkshopCard } from '@/components/WorkshopCard'
import '@/styles/gift-cards.css'
import type { ReactNode } from 'react'
import type { PublicWorkshop } from '@/lib/catalogue'
import type { CalendarSession } from '@/lib/calendar'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'

export function WorkshopCatalogueContent({ saved, workshops, sessions = [], agenda, giftNote = false }: { saved: EditorialData; workshops: PublicWorkshop[]; sessions?: CalendarSession[]; agenda: ReactNode; giftNote?: boolean }) {
  const content = useEditorial('page-ateliers', saved)
  const photo = content.image('photo')
  const full = new Set(workshops.filter((workshop) => {
    const dates = sessions.filter((session) => session.workshopSlug === workshop.slug)
    return dates.length > 0 && dates.every((session) => session.state === 'full' || session.remainingSeats === 0)
  }).map((workshop) => workshop.slug))
  return (
    <>
      <section data-preview-section="page-ateliers-0" className="page-hero pink-hero workshop-catalogue-hero">
        <div className="wrap split">
          <div>
            <p className="eyebrow">{content.text('eyebrow')}</p>
            <h1>
              <EditorialLines text={content.text('title')} />
              <br />
              <em>{content.text('accent')}</em>
            </h1>
            <p>{content.text('introduction')}</p>
            <a className="button button-yellow" href="#les-ateliers">
              Trouver mon atelier <span aria-hidden="true"><ArrowDown /></span>
            </a>
            <a className="text-link workshop-agenda-link" href="#calendrier">
              Voir les prochaines dates
            </a>
          </div>
          {photo
            ? <EditorialPhoto photo={photo} eager className="hero-portrait" />
            : <Photo name="atelier-partage" alt="Des participantes sourient et créent ensemble à l’atelier UNICA." eager className="hero-portrait" />}
        </div>
      </section>
      <section className="section wrap" id="les-ateliers">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{content.text('listEyebrow')}</p>
            <h2>
              {content.text('listTitle')}
              <br />
              <em>{content.text('listAccent')}</em>
            </h2>
          </div>
          <p>{content.text('listText')}</p>
        </div>
        <div className="workshop-grid">
          {workshops.map((workshop, index) => (
            <WorkshopCard workshop={{ ...workshop, soldOut: full.has(workshop.slug) }} index={index} key={workshop.slug} showDetails />
          ))}
        </div>
        {giftNote ? <GiftAtelierNote /> : null}
      </section>
      {agenda}
      <section data-preview-section="page-ateliers-1" className="steps-section section wrap">
        <p className="eyebrow">{content.text('stepsEyebrow')}</p>
        <h2>{content.text('stepsTitle')}</h2>
        <div className="steps">
          <article>
            <span>01</span>
            <h3>{content.text('stepOne')}</h3>
            <p>{content.text('stepOneText')}</p>
          </article>
          <article>
            <span>02</span>
            <h3>{content.text('stepTwo')}</h3>
            <p>{content.text('stepTwoText')}</p>
          </article>
          <article>
            <span>03</span>
            <h3>{content.text('stepThree')}</h3>
            <p>{content.text('stepThreeText')}</p>
          </article>
        </div>
      </section>
      <section data-preview-section="page-ateliers-2" className="faq-section section wrap">
        <div>
          <p className="eyebrow">{content.text('faqEyebrow')}</p>
          <h2>
            {content.text('faqTitle')}
            <br />
            <em>{content.text('faqAccent')}</em>
          </h2>
        </div>
        <div className="faq-list">
          <details>
            <summary>{content.text('dateQuestion')}</summary>
            <p>{content.text('dateAnswer')}</p>
          </details>
          <details>
            <summary>{content.text('kidsQuestion')}</summary>
            <p>{content.text('kidsAnswer')}</p>
          </details>
          <details>
            <summary>{content.text('groupQuestion')}</summary>
            <p>{content.text('groupAnswer')}</p>
            <SiteLink className="text-link" href="/contact/?sujet=Atelier%20priv%C3%A9#formulaire">
              Préparer mon projet de groupe <span aria-hidden="true"><ArrowRight /></span>
            </SiteLink>
          </details>
        </div>
      </section>
      <EditorialSections sections={content.extraSections} preview="page-ateliers" />
      <CallToAction title={content.text('contactTitle')} text={content.text('contactText')} />
    </>
  )
}
