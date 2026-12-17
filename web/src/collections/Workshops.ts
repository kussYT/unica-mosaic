import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'

import { cardTones } from '../lib/card-tones'
import { publishedOrStaff } from '../access/published'
import { isAdmin, isStaff } from '../access/roles'

const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const guardPublication: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data
  const price = data.priceCents !== undefined ? data.priceCents : originalDoc?.priceCents
  const deposit = data.depositCents !== undefined ? data.depositCents : originalDoc?.depositCents
  const status = data._status !== undefined ? data._status : originalDoc?._status
  if (typeof price === 'number' && price < 0) {
    throw new Error('Le tarif total ne peut pas être négatif.')
  }
  if (typeof deposit === 'number' && deposit < 0) {
    throw new Error('L’acompte ne peut pas être négatif.')
  }
  if (typeof deposit === 'number' && typeof price !== 'number') {
    throw new Error('Indiquez le tarif total avant l’acompte.')
  }
  if (typeof deposit === 'number' && typeof price === 'number' && deposit > price) {
    throw new Error('L’acompte ne peut pas dépasser le tarif total.')
  }
  if (status === 'published' && typeof price !== 'number') {
    throw new Error('Le tarif total doit être confirmé avant publication.')
  }
  if (status === 'published' && typeof deposit !== 'number') data.depositCents = 0
  return data
}

export const Workshops: CollectionConfig = {
  slug: 'workshops',
  labels: { singular: 'Atelier', plural: 'Ateliers' },
  admin: { useAsTitle: 'title', group: 'Ateliers et inscriptions', defaultColumns: ['title', 'tone', 'priceCents', 'depositCents', '_status'] },
  versions: { drafts: true },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: publishedOrStaff,
    update: isStaff,
  },
  hooks: { beforeChange: [guardPublication] },
  fields: [
    { name: 'title', label: 'Titre', type: 'text', required: true },
    {
      name: 'tone',
      label: 'Couleur de la carte',
      type: 'select',
      defaultValue: 'pink',
      options: cardTones.map(({ value, label }) => ({ value, label })),
      admin: {
        description: 'Choisissez ici la couleur de la carte sur le site.',
      },
    },
    {
      name: 'tonePreview',
      type: 'ui',
      admin: { components: { Field: './components/admin/ToneField#ToneField' } },
    },
    {
      name: 'cover',
      label: 'Photo de couverture',
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { contains: 'image/' } },
      admin: { description: 'La photo de la carte et de la fiche. Le cadrage est juste en dessous.' },
    },
    {
      name: 'coverFrame',
      type: 'ui',
      admin: { components: { Field: './components/admin/CoverFrame#CoverFrame' } },
    },
    { name: 'coverX', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'coverY', type: 'number', defaultValue: 50, min: 0, max: 100, admin: { hidden: true } },
    { name: 'coverZoom', type: 'number', defaultValue: 1, min: 1, max: 3, admin: { hidden: true } },
    {
      name: 'slug',
      label: 'Adresse de la page',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { hidden: true, description: 'Identifiant de l’URL, par exemple recolle-toi-meuf. Laisser vide pour le remplir à partir du titre.' },
      hooks: {
        beforeValidate: [
          ({ value, siblingData }) => {
            if (typeof value === 'string' && value.trim()) return slugify(value)
            if (typeof siblingData?.title === 'string') return slugify(siblingData.title)
            return value
          },
        ],
      },
    },
    { name: 'label', label: 'Surtitre', type: 'text' },
    { name: 'summary', label: 'Description courte', type: 'textarea', required: true },
    { name: 'description', label: 'Description longue', type: 'textarea', required: true },
    {
      name: 'homeDisplay',
      label: 'Affichage sur la page d’accueil',
      type: 'select',
      defaultValue: 'image',
      options: [
        { label: 'Une seule image', value: 'image' },
        { label: 'Un carrousel des photos', value: 'carousel' },
      ],
      admin: { description: 'Concerne la carte de l’atelier sur la page principale. Le carrousel utilise les photos de la galerie.' },
    },
    {
      name: 'seatsMessage',
      label: 'Message quand il reste des places',
      type: 'text',
      admin: { description: 'Écrivez {{places}} là où le nombre doit apparaître. Laisser vide pour la phrase automatique.' },
    },
    {
      name: 'fullMessage',
      label: 'Message quand c’est complet',
      type: 'text',
      admin: { description: 'Affiché si la date est marquée complète, ou s’il ne reste plus de place. Laisser vide pour « Complet ».' },
    },
    {
      name: 'gallery',
      label: 'Photos et vidéos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
    },
    {
      name: 'galleryFrame',
      type: 'ui',
      admin: {
        components: { Field: './components/admin/PhotoFrame#PhotoFrame' },
        custom: { ratio: 16 / 10, many: true },
      },
    },
    { name: 'galleryFrames', type: 'json', admin: { hidden: true } },
    {
      name: 'priceCents',
      label: 'Tarif total',
      type: 'number',
      min: 0,
      admin: {
        description: 'Laisser vide tant que le tarif n’est pas confirmé.',
        components: {
          Field: './components/admin/EurosField#EurosField',
          Cell: './components/admin/EurosField#EurosCell',
        },
      },
    },
    {
      name: 'priceUnit',
      label: 'Unité du prix',
      type: 'select',
      defaultValue: 'person',
      options: [
        { label: 'Par personne', value: 'person' },
        { label: 'Par duo', value: 'duo' },
      ],
      admin: {
        description: 'Le montant reste le même. Le site affiche « / personne » ou « / duo » à côté du prix.',
      },
    },
    {
      name: 'depositCents',
      label: 'Acompte',
      type: 'number',
      min: 0,
      admin: {
        description: 'Laisser 0. L’acompte n’est proposé au client que si le réglage global est activé.',
        components: {
          Field: './components/admin/EurosField#EurosField',
          Cell: './components/admin/EurosField#EurosCell',
        },
      },
      validate: (value: number | null | undefined, { siblingData }: { siblingData: { priceCents?: number | null } }) => {
        if (value == null) return true
        if (value < 0) return 'L’acompte ne peut pas être négatif.'
        const price = siblingData.priceCents
        if (typeof price === 'number' && value > price) return 'L’acompte ne peut pas dépasser le tarif total.'
        if (typeof price !== 'number') return 'Indiquez le tarif total avant l’acompte.'
        return true
      },
    },
    {
      name: 'durationMinutes',
      label: 'Durée (minutes)',
      type: 'number',
      min: 1,
      admin: { description: 'Laisser vide tant que la durée n’est pas confirmée.' },
    },
    { name: 'practicalInfo', label: 'Informations pratiques', type: 'textarea', admin: { hidden: true } },
    {
      name: 'emailNotice',
      label: 'Consigne dans l’e-mail',
      type: 'textarea',
      admin: {
        description: 'Facultatif. Remplace la consigne d’arrivée dans la confirmation de cet atelier seulement. Vide : le texte général. « Recolle-toi meuf » garde « les meufs » si le texte contient « les artistes ».',
      },
    },
    { name: 'showPracticalInfo', label: 'Afficher le bloc Infos pratiques', type: 'checkbox', defaultValue: true, admin: { hidden: true } },
    {
      name: 'practicalMedia',
      label: 'Vidéo de la fiche',
      type: 'upload',
      relationTo: 'media',
      filterOptions: { mimeType: { equals: 'video/mp4' } },
      admin: { description: 'Facultatif. Choisissez une vidéo MP4 déjà dans Médias, ou importez-en une nouvelle. 30 Mo maximum. Laissez vide pour ne rien afficher. Vous pouvez la remplacer ou la retirer.' },
    },
    { name: 'practicalVideoPath', label: 'Vidéo déjà en ligne', type: 'text', admin: { hidden: true } },
  ],
}
