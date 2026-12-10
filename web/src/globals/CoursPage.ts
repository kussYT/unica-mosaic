import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

const text = (name: string, label: string, description: string): GlobalConfig['fields'][number] => ({
  name, label, type: 'textarea',
  admin: { description, rows: 3 },
})

export const CoursPage: GlobalConfig = {
  slug: 'page-cours',
  label: 'Page Cours de mosaïque',
  access: { read: () => true, update: isStaff },
  fields: [
    {
      name: 'published',
      label: 'Afficher le contenu sur le site',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Laisser décoché tant que le texte, les horaires et les tarifs ne sont pas fournis. La page reste accessible, sans offre inventée.' },
    },
    { name: 'title', label: 'Titre', type: 'text', defaultValue: 'Cours de mosaïque' },
    text('subtitle', 'Sous-titre', 'Facultatif. Le bloc disparaît s’il est vide.'),
    text('description', 'Description', 'Présentation générale. Laisser vide tant que le texte n’est pas rédigé.'),
    {
      name: 'photo', label: 'Photo principale', type: 'upload', relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'Facultative.' },
    },
    {
      name: 'gallery', label: 'Galerie', type: 'upload', relationTo: 'media', hasMany: true,
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'Facultative. Aucune image n’est affichée si la galerie est vide.' },
    },
    {
      name: 'video', label: 'Vidéo', type: 'upload', relationTo: 'media',
      filterOptions: { mimeType: { equals: 'video/mp4' } },
      admin: { description: 'Facultative. MP4, 30 Mo maximum. Elle ne se télécharge qu’au moment de la lecture.' },
    },
    text('presentation', 'Présentation des cours', 'Ce qui se passe pendant un cours. Laisser vide pour masquer le bloc.'),
    text('practicalInfo', 'Informations pratiques', 'Laisser vide pour masquer le bloc.'),
    text('prices', 'Tarifs', 'N’écrire un tarif que lorsqu’il est confirmé. Vide : le bloc n’apparaît pas.'),
    text('schedule', 'Horaires', 'Laisser vide tant que les horaires ne sont pas confirmés.'),
    text('registration', 'Modalités d’inscription', 'Sans réservation en ligne pour le moment. Laisser vide pour masquer le bloc.'),
    { name: 'actionLabel', label: 'Texte du bouton', type: 'text', admin: { description: 'Le bouton n’apparaît que si le texte et le lien sont remplis.' } },
    { name: 'actionHref', label: 'Lien du bouton', type: 'text', admin: { description: 'Par exemple /contact/?sujet=Cours%20de%20mosaïque' } },
    { name: 'seoTitle', label: 'Titre pour les moteurs de recherche', type: 'text' },
    text('seoDescription', 'Description pour les moteurs de recherche', 'Facultative. Le site reste en noindex tant que le lancement public n’est pas validé.'),
  ],
}
