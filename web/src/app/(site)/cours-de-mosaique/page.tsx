import type { Metadata } from 'next'

import { ArrowNorthEast } from '@/components/Icons'
import { pageMeta } from '@/lib/meta'
import '@/styles/agenda.css'

export const metadata: Metadata = pageMeta(
  'Cours de mosaïque',
  'Page en préparation pour les cours de mosaïque UNICA. Les horaires, les tarifs et les modalités restent à confirmer.',
)

export default function MosaicLessonsPage() {
  return (
    <article className="section wrap lesson-page">
      <p className="eyebrow">EN PRÉPARATION</p>
      <h1>Cours de <em>mosaïque.</em></h1>
      <p className="lead">
        Cette page accueillera la présentation des cours. Le texte, les photos, les horaires, les tarifs et la différence avec les ateliers seront définis avec Marie. Rien de tout cela n’est encore une offre.
      </p>
      <div className="lesson-grid">
        <section>
          <h2>Présentation</h2>
          <p>Emplacement du texte de présentation. À rédiger avec Marie.</p>
        </section>
        <section>
          <h2>Photos</h2>
          <p>Emplacement des photos déjà fournies. Aucune image n’est affichée tant que le choix n’est pas fait.</p>
        </section>
        <section>
          <h2>Horaires et modalités</h2>
          <p>À préciser. Aucune durée, aucun lieu et aucune condition d’annulation ne sont indiqués ici.</p>
        </section>
        <section>
          <h2>Tarifs</h2>
          <p>À préciser. Aucun prix n’est affiché.</p>
        </section>
      </div>
      <a className="button" href="/contact/?sujet=Cours%20de%20mosa%C3%AFque">
        Écrire à l’atelier <span aria-hidden="true"><ArrowNorthEast /></span>
      </a>
    </article>
  )
}
