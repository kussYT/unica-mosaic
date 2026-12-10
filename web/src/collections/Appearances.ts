import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../access/roles'

export const Appearances: CollectionConfig = {
  slug: 'appearances',
  labels: { singular: 'Événement', plural: 'Événements' },
  admin: {
    useAsTitle: 'title',
    group: 'Ateliers et inscriptions',
    defaultColumns: ['title', 'startsAt', 'place'],
    description: 'Marchés, salons et autres rendez-vous. Ils apparaissent dans le calendrier du tableau de bord.',
  },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: isStaff,
    update: isStaff,
  },
  fields: [
    { name: 'title', label: 'Nom', type: 'text', required: true },
    {
      name: 'startsAt',
      label: 'Début',
      type: 'date',
      required: true,
      admin: { date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeFormat: 'HH:mm' } },
    },
    {
      name: 'endsAt',
      label: 'Fin',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeFormat: 'HH:mm' } },
      validate: (value: Date | string | null | undefined, { siblingData }: { siblingData: { startsAt?: string } }) => {
        if (!value || !siblingData.startsAt) return true
        if (new Date(String(value)).getTime() <= new Date(siblingData.startsAt).getTime()) {
          return 'La fin doit être postérieure au début.'
        }
        return true
      },
    },
    { name: 'place', label: 'Lieu', type: 'text' },
    { name: 'note', label: 'Note', type: 'textarea' },
  ],
}
