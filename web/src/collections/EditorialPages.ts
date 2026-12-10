import type { Field, GlobalConfig, Tab } from 'payload'

import { isStaff } from '../access/roles'
import { editorial, type EditorialPage } from '../data/editorial'

const previewPath: Record<EditorialPage, string> = {
  'page-accueil': '/',
  'page-ateliers': '/ateliers/',
  'page-creations': '/realisations/',
  'page-boutique': '/boutique/',
  'page-privatisation': '/privatisation/',
  'page-contact': '/contact/',
  navigation: '/',
}

function image(name: string, label: string, hasMany = false): Field {
  return {
    name, label, type: 'upload', relationTo: 'media', hasMany,
    filterOptions: { mimeType: { contains: 'image/' } },
  }
}

export const EditorialPages: GlobalConfig[] = (Object.entries(editorial) as
  [EditorialPage, (typeof editorial)[EditorialPage]][]).map(([slug, page]) => {
  const tabs: Tab[] = page.sections.map(({ label, fields }) => ({
    label,
    fields: Object.entries(fields).map(([name, [fieldLabel, value]]): Field => {
      if (value === 'photo' || value === 'photos') return image(name, fieldLabel, value === 'photos')
      if (value === 'video') return {
        name, label: fieldLabel, type: 'upload', relationTo: 'media',
        filterOptions: { mimeType: { in: ['video/mp4', 'video/webm'] } },
        admin: { description: 'Choisir une séquence courte. Pour masquer l’introduction, utilisez le réglage ci-dessous.' },
      }
      return { name, label: fieldLabel, type: 'textarea', defaultValue: value,
        admin: { rows: value.includes('\n') || value.length > 90 ? 3 : 1 } }
    }),
  }))
  if (slug === 'page-accueil') {
    tabs[0].fields.push({
      name: 'hideIntro', label: 'Masquer la vidéo d’introduction', type: 'checkbox', defaultValue: false,
    })
  }
  if (slug !== 'navigation') tabs.push({
    label: 'Blocs supplémentaires',
    fields: [{
      name: 'extraSections', label: 'Blocs en bas de page', labels: { singular: 'Bloc', plural: 'Blocs' },
      type: 'array', maxRows: 12,
      admin: { description: 'Ajoutez et réordonnez des blocs de texte et de photo sous le contenu existant.' },
      fields: [
        { name: 'title', label: 'Titre', type: 'text', required: true },
        { name: 'text', label: 'Texte', type: 'textarea' },
        image('photo', 'Photo'),
      ],
    }],
  })
  return {
    slug,
    label: page.label,
    admin: {
      group: 'Pages du site',
      livePreview: {
        openByDefault: true,
        url: `${previewPath[slug]}?apercu=${slug}`,
        breakpoints: [{ label: 'Mobile', name: 'mobile', width: 390, height: 844 }],
      },
    },
    access: { read: () => true, update: isStaff },
    fields: [{ type: 'tabs', tabs }],
  }
})
