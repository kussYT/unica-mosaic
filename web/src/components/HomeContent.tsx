'use client'

import { Fragment, useLayoutEffect } from 'react'
import { CallToAction } from '@/components/CallToAction'
import { GiftHomeHighlight } from '@/components/GiftHomeHighlight'
import { ArrowNorthEast, Asterisk } from '@/components/Icons'
import { HomePaths } from '@/components/HomePaths'
import { EditorialLines, EditorialSections } from '@/components/EditorialContent'
import { PhotoCarousel } from '@/components/PhotoCarousel'
import { VideoIntro } from '@/components/VideoIntro'
import { WorkshopCard } from '@/components/WorkshopCard'
import { SiteLink } from '@/components/SiteLink'
import { WorkshopCalendar } from '@/components/WorkshopCalendar'
import type { CalendarSession } from '@/lib/calendar'
import type { PublicWorkshop } from '@/lib/catalogue'
import { useEditorial } from '@/components/LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'
import '@/styles/gift-cards.css'

function soldOutSlugs(sessions: CalendarSession[]) {
  const flags = new Map<string, boolean[]>()
  for (const session of sessions) {
    const full = session.state === 'full' || session.remainingSeats === 0
    flags.set(session.workshopSlug, [...(flags.get(session.workshopSlug) ?? []), full])
  }
  return new Set([...flags].filter(([, values]) => values.length > 0 && values.every(Boolean)).map(([slug]) => slug))
}

export function HomeContent({ saved, workshops, sessions, giftHighlight = false }: { saved: EditorialData; workshops: PublicWorkshop[]; sessions: CalendarSession[]; giftHighlight?: boolean }) {
  const content = useEditorial('page-accueil', saved)
  const fullWorkshops = soldOutSlugs(sessions)
  const dateCount = (slug: string) => sessions.filter((session) => session.workshopSlug === slug && session.state !== 'cancelled').length
  useLayoutEffect(() => {
    if (window.location.hash !== '#studio') return
    const align = () => {
      const target = document.getElementById('studio')
      const header = document.querySelector('.site-header')
      if (!target || !header) return
      const offset = header.getBoundingClientRect().height + 16
      const top = target.getBoundingClientRect().top + window.scrollY - offset
      window.scrollTo(0, top)
    }
    align()
    const frame = requestAnimationFrame(align)
    return () => cancelAnimationFrame(frame)
  }, [])
  const featured = [...workshops]
    .sort((a, b) => dateCount(b.slug) - dateCount(a.slug) || a.name.localeCompare(b.name, 'fr'))
    .slice(0, 4)
  return (
    <>
      {!content.hideIntro && <VideoIntro video={content.video('introVideo')} poster={content.image('introPoster')?.url} />}
      <section data-preview-section="page-accueil-0" className="home-hero home-hero-craft wrap">
        <div className="hero-copy">
          <h1>
            <EditorialLines text={content.text('heroTitle')} />
            <br />
            <em>{content.text('heroAccent')}</em>
          </h1>
          <div className="hero-actions">
            <SiteLink className="button" href="/realisations/">
              {content.text('heroLink')} <span aria-hidden="true"><ArrowNorthEast /></span>
            </SiteLink>
            <SiteLink className="text-link" href="/ateliers/">Les ateliers</SiteLink>
          </div>
        </div>
        <div className="hero-craft-visual">
          <img className="hero-tool hero-tool-nippers" src="/brand/pince-coupe.png" alt="" aria-hidden="true" />
          <img className="hero-tool hero-tool-rollers" src="/brand/pince-roulette.png" alt="" aria-hidden="true" />
          <div className="hero-craft-frame">
            <PhotoCarousel
              names={['atelier-mains', 'atelier-partage', 'atelier-table']}
              photos={content.photos('heroPhotos')}
              alt="Des mains assemblent patiemment des tesselles de mosaïque à l’atelier UNICA."
              eager
              sizes="(max-width: 760px) calc(100vw - 40px), 58vw"
              intervalMs={7200}
              startDelayMs={900}
            />
          </div>
        </div>
      </section>
      <div data-preview-section="page-accueil-1"><HomePaths cardsContent={[
        { title: content.text('creationsCard'), photo: content.image('creationsCardPhoto') },
        { title: content.text('workshopsCard'), photo: content.image('workshopsCardPhoto') },
        { title: content.text('kidsCard'), photo: content.image('kidsCardPhoto') },
      ]} /></div>
      <div className="brand-ribbon">
        {content.text('ribbon').split('\n').map((word) => word.trim()).filter(Boolean).map((word, index) => (
          <Fragment key={index}><span>{word}</span><b aria-hidden="true"><Asterisk /></b></Fragment>
        ))}
      </div>
      <section className="section wrap">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{content.text('universeEyebrow')}</p>
            <h2>
              {content.text('universeTitle')}
              <br />
              <em>{content.text('universeAccent')}</em>
            </h2>
          </div>
        </div>
        <div className="universe-grid">
          <SiteLink className="universe-card" href="/realisations/">
            <PhotoCarousel
              names={['boutique', 'dalida', 'lion', 'blason']}
              photos={content.photos('creationsPhotos')}
              alt="Des créations en mosaïque réalisées par UNICA."
              sizes="(max-width: 760px) calc(100vw - 40px), 46vw"
              intervalMs={6100}
              startDelayMs={2500}
            />
            <div>
              <span className="eyebrow">{content.text('creationsEyebrow')}</span>
              <h3>
                <EditorialLines text={content.text('creationsTitle')} />
              </h3>
              <span className="circle-arrow" aria-hidden="true">
                <ArrowNorthEast />
              </span>
            </div>
          </SiteLink>
          <SiteLink className="universe-card" href="/ateliers/">
            <PhotoCarousel
              names={['atelier-table', 'atelier-partage', 'atelier-mains']}
              photos={content.photos('workshopsPhotos')}
              alt="Des moments de création partagés pendant les ateliers UNICA."
              sizes="(max-width: 760px) calc(100vw - 40px), 46vw"
              intervalMs={7700}
              startDelayMs={4100}
            />
            <div>
              <span className="eyebrow">{content.text('workshopsEyebrow')}</span>
              <h3>
                <EditorialLines text={content.text('workshopsTitle')} />
              </h3>
              <span className="circle-arrow" aria-hidden="true">
                <ArrowNorthEast />
              </span>
            </div>
          </SiteLink>
        </div>
      </section>
      <section data-preview-section="page-accueil-2" className="workshops-section section">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{content.text('catalogueEyebrow')}</p>
              <h2>
                {content.text('catalogueTitle')}
                <br />
                <em>{content.text('catalogueAccent')}</em>
              </h2>
            </div>
            <SiteLink className="text-link" href="/ateliers/">
              {content.text('catalogueLink')} <span aria-hidden="true"><ArrowNorthEast /></span>
            </SiteLink>
          </div>
          <div className="workshop-grid">
            {featured.map((workshop, index) => (
              <WorkshopCard workshop={{ ...workshop, soldOut: fullWorkshops.has(workshop.slug) }} index={index} key={workshop.slug} rotating />
            ))}
          </div>
        </div>
      </section>
      <WorkshopCalendar sessions={sessions} heading={{
        eyebrow: content.text('calendarEyebrow'),
        title: content.text('calendarTitle'),
        accent: content.text('calendarAccent'),
      }} />
      <section data-preview-section="page-accueil-3" className="studio-section section wrap">
        <div className="studio-image">
          <PhotoCarousel
            names={['lion', 'tortue', 'dalida']}
            photos={content.photos('studioPhotos')}
            alt="Des mosaïques UNICA prennent forme, morceau après morceau."
            sizes="(max-width: 760px) calc(100vw - 40px), 45vw"
            intervalMs={8300}
            startDelayMs={5300}
          />
        </div>
        <div className="studio-copy" id="studio">
          <p className="eyebrow">{content.text('studioEyebrow')}</p>
          <h2>
            <EditorialLines text={content.text('studioTitle')} />
            <br />
            <em>{content.text('studioAccent')}</em>
          </h2>
          <p>
            {content.text('studioIntroduction')}
          </p>
          <p>{content.text('studioText')}</p>
          <SiteLink className="text-link" href="/realisations/">
            {content.text('studioLink')} <span aria-hidden="true"><ArrowNorthEast /></span>
          </SiteLink>
        </div>
      </section>
      <EditorialSections sections={content.extraSections} preview="page-accueil" />
      {giftHighlight ? <GiftHomeHighlight /> : null}
      <CallToAction title={content.text('contactTitle')} text={content.text('contactText')} />
    </>
  )
}
