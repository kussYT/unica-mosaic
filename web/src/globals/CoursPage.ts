import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

const text = (name: string, label: string, description: string): GlobalConfig['fields'][number] => ({
  name, label, type: 'textarea',
  admin: { description, rows: 3 },
})

export const CoursPage: GlobalConfig = {
  slug: 'page-cours',
  label: 'Page Cours',
  admin: {
    group: 'Pages du site',
    livePreview: {
      openByDefault: true,
      url: '/cours-de-mosaique/?apercu=page-cours',
      breakpoints: [{ label: 'Mobile', name: 'mobile', width: 390, height: 844 }],
    },
  },
  access: { read: () => true, update: isStaff },
  fields: [
    {
      name: 'published',
      label: 'Afficher le contenu sur le site',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Laisser décoché tant que le texte n’est pas prêt. Aucun tarif n’est affiché.' },
    },
    { name: 'title', label: 'Titre', type: 'text', defaultValue: 'Cours de mosaïque' },
    text('subtitle', 'Sous-titre', 'Facultatif. Le bloc disparaît s’il est vide.'),
    text('description', 'Texte à côté du titre', 'Court texte sous le titre. Pas de tarif.'),
    {
      name: 'photo', label: 'Photo principale', type: 'upload', relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'À gauche du titre. Vide : le flyer rose reste affiché. Pour le remplacer, choisissez une photo ici. Le bouton Recadrer est juste en dessous.' },
    },
    {
      name: 'photoFrame', type: 'ui',
      admin: {
        components: { Field: './components/admin/PhotoFrame#PhotoFrame' },
        custom: { ratio: 670 / 620, fallback: '/media/cours-mosaique.png' },
      },
    },
    { name: 'photoX', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'photoY', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'photoZoom', type: 'number', defaultValue: 1, min: 1, max: 3, admin: { hidden: true } },
    { name: 'sessionOne', label: 'Session 1', type: 'text', defaultValue: 'Février', admin: { description: 'Prochaine session du trimestre. Vide : elle n’apparaît pas.' } },
    { name: 'sessionTwo', label: 'Session 2', type: 'text', defaultValue: 'Mars' },
    { name: 'sessionThree', label: 'Session 3', type: 'text', defaultValue: 'Avril' },
    text('presentation', 'Présentation', 'Texte à gauche, sous « À votre rythme ». Pas de tarif.'),
    {
      name: 'video', label: 'Vidéo à droite du texte', type: 'upload', relationTo: 'media',
      filterOptions: { mimeType: { equals: 'video/mp4' } },
      admin: { description: 'Facultative. MP4, 30 Mo maximum. Si elle est choisie, elle s’affiche à droite du texte. Laissez vide pour utiliser la photo, ou pour ne rien afficher.' },
    },
    {
      name: 'asidePhoto', label: 'Photo à droite du texte', type: 'upload', relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'À la place de la vidéo. Si une vidéo est choisie, c’est la vidéo qui s’affiche. Le bouton Recadrer est juste en dessous.' },
    },
    {
      name: 'asidePhotoFrame', type: 'ui',
      admin: {
        components: { Field: './components/admin/PhotoFrame#PhotoFrame' },
        custom: { ratio: 4 / 3 },
      },
    },
    { name: 'asidePhotoX', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'asidePhotoY', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'asidePhotoZoom', type: 'number', defaultValue: 1, min: 1, max: 3, admin: { hidden: true } },
    {
      name: 'gallery', label: 'Galerie', type: 'upload', relationTo: 'media', hasMany: true,
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'Facultative. Aucune image n’est affichée si la galerie est vide.' },
    },
    text('practicalInfo', 'Informations pratiques', 'Sous la liste, à gauche. Laisser vide pour ne pas l’afficher.'),
    {
      name: 'prices', label: 'Tarifs', type: 'textarea',
      admin: { hidden: true },
    },
    { name: 'schedule', type: 'textarea', admin: { hidden: true } },
    { name: 'registration', type: 'textarea', admin: { hidden: true } },
    { name: 'actionLabel', type: 'text', admin: { hidden: true } },
    { name: 'actionHref', type: 'text', admin: { hidden: true } },
    { name: 'seoTitle', label: 'Titre pour les moteurs de recherche', type: 'text' },
    text('seoDescription', 'Description pour les moteurs de recherche', 'Facultative. Le site reste en noindex tant que le lancement public n’est pas validé.'),
  ],
}
