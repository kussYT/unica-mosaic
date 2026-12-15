'use client'

import { CourseRequest } from '@/components/CourseRequest'
import { useLiveDocument } from '@/components/LiveEditorial'
import { ScrollVideo } from '@/components/ScrollVideo'
import { plainTitle } from '@/data/editorial-content'
import { appliedCover } from '@/lib/cover-style'
import type { PageCours } from '@/payload-types'

type MediaFile = { url?: string | null; alt?: string | null }

export type CoursSaved = PageCours & {
  photoX?: number | null
  photoY?: number | null
  photoZoom?: number | null
  asidePhotoX?: number | null
  asidePhotoY?: number | null
  asidePhotoZoom?: number | null
}

const fileOf = (value: unknown): MediaFile | null => {
  if (!value || typeof value !== 'object') return null
  const file = value as MediaFile
  return file.url ? file : null
}

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const presentationItems = (value: string) =>
  value
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((item) => item.trim())
    .filter(Boolean)

const fallbackPhoto = '/media/cours-mosaique.png'

export function CoursContent({ saved }: { saved: CoursSaved }) {
  const page = useLiveDocument('page-cours', saved)
  const published = page.published === true
  const title = plainTitle(clean(page.title) || 'Cours de mosaïque')
  const photo = fileOf(page.photo)
  const sessions = [clean(page.sessionOne), clean(page.sessionTwo), clean(page.sessionThree)].filter(Boolean)
  const formSessions = sessions.length ? sessions : ['Février', 'Mars', 'Avril']
  const nextSession = clean(page.sessionOne) || 'Février'
  const pace = presentationItems(clean(page.presentation))
  const practical = clean(page.practicalInfo)
  const photoUrl = photo?.url || fallbackPhoto
  const gallery = (Array.isArray(page.gallery) ? page.gallery : [])
    .map(fileOf)
    .filter((file): file is MediaFile => Boolean(file?.url))
  const video = fileOf(page.video)
  const aside = fileOf(page.asidePhoto)
  const showVideo = Boolean(video?.url)
  const showPhoto = Boolean(aside?.url) && !showVideo
  const showStory = Boolean(pace.length || practical || showVideo || showPhoto)

  return (
    <>
      <section className="workshop-detail wrap course-intro">
        <div className="detail-photo">
          <img src={photoUrl} alt={photo?.alt || 'Cours de mosaïque à l’atelier UNICA'} style={appliedCover({ x: page.photoX ?? undefined, y: page.photoY ?? undefined, zoom: page.photoZoom ?? undefined })} />
        </div>
        <div className="detail-copy">
          <p className="eyebrow">{published ? 'COURS' : 'EN PRÉPARATION'}</p>
          <h1>{title.includes(' ') ? <>{title.split(' ').slice(0, -1).join(' ')} <em>{title.split(' ').slice(-1)}</em></> : title}</h1>
          {published && clean(page.subtitle) ? <p className="lead">{clean(page.subtitle)}</p> : null}
          {published && clean(page.description) ? <p>{clean(page.description)}</p> : <p className="lead">Vous avez un projet perso ? Marie vous accompagne, à votre rythme, en petit groupe.</p>}
          <div className="course-sessions">
            <p className="course-sessions-line">Prochaine session : {nextSession}</p>
          </div>
          <p className="quiet-note">Le règlement s’effectue directement à l’atelier.</p>
          {published ? <a className="button button-yellow course-request-link" href="#demande">Faire ma demande</a> : <p className="quiet-note">Le formulaire s’ouvre quand Marie publie la page.</p>}
        </div>
      </section>
      {published && showStory ? (
        <section className={`section wrap detail-info course-pace${showVideo || showPhoto ? '' : ' is-text'}`}>
          <div>
            <p className="eyebrow">LE COURS</p>
            <h2>{pace.length ? 'À votre rythme' : 'Sur place'}</h2>
            {pace.length ? (
              <ul>
                {pace.map((item, index) => (
                  <li key={`${index}-${item}`}>{item}</li>
                ))}
              </ul>
            ) : null}
            {practical ? <p>{practical}</p> : null}
          </div>
          {showVideo && video?.url ? <ScrollVideo src={video.url} label={video.alt || 'Vidéo du cours de mosaïque'} /> : null}
          {showPhoto && aside?.url ? (
            <div className="course-aside">
              <img
                src={aside.url}
                alt={aside.alt || 'Cours de mosaïque à l’atelier UNICA'}
                style={appliedCover({ x: page.asidePhotoX ?? undefined, y: page.asidePhotoY ?? undefined, zoom: page.asidePhotoZoom ?? undefined })}
              />
            </div>
          ) : null}
        </section>
      ) : null}
      {published && gallery.length ? (
        <section className="section wrap workshop-photos" aria-label="Photos du cours de mosaïque">
          <p className="eyebrow">EN IMAGES</p>
          <h2>Les photos du cours</h2>
          <ul>
            {gallery.map((file, index) => (
              <li key={`${file.url}-${index}`}>
                <img src={file.url || ''} alt={file.alt || 'Cours de mosaïque à l’atelier UNICA'} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {published ? (
        <section className="section wrap contact-section" id="demande">
          <div className="contact-copy">
            <p className="eyebrow">DEMANDE</p>
            <h2>Demander votre session <em>au trimestre</em></h2>
            <p>Choisissez la session du trimestre que Marie a indiquée. Ce formulaire envoie une demande. Il ne réserve pas une place et n’encaisse rien.</p>
          </div>
          <div className="contact-panel">
            <CourseRequest sessions={formSessions} />
          </div>
        </section>
      ) : null}
    </>
  )
}
