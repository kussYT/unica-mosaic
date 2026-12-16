import type {
  CollectionAfterChangeHook,
  CollectionAfterReadHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
} from 'payload'

import { publishedOrStaff } from '../access/published'
import { isAdmin, isStaff } from '../access/roles'
import { getOccupiedSeats, getRemainingSeats, syncSessionAvailability } from '../lib/availability'

const isConfirmedCapacity = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1

const rememberManualFull: CollectionBeforeChangeHook = async ({ data, originalDoc, context, req }) => {
  if (!data || context?.availabilitySync) return data
  const stateChanged = data.state !== undefined && data.state !== originalDoc?.state
  if (stateChanged && data.state === 'scheduled' && originalDoc?.manualFull === true && originalDoc.id != null) {
    const capacity = data.capacity !== undefined ? data.capacity : originalDoc.capacity
    if (typeof capacity === 'number') {
      const occupied = await getOccupiedSeats(req.payload, originalDoc.id)
      if (occupied >= capacity) {
        throw new Error('Il ne reste plus de place. La séance ne peut pas être rouverte.')
      }
    }
  }
  if (stateChanged && (data.state === 'scheduled' || data.state === 'cancelled')) {
    data.manualFull = false
    return data
  }
  if (data.manualFull === true || (stateChanged && data.state === 'full')) {
    data.manualFull = true
    data.state = 'full'
  }
  return data
}

const guardSession: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data
  const startsAt = data.startsAt !== undefined ? data.startsAt : originalDoc?.startsAt
  const endsAt = data.endsAt !== undefined ? data.endsAt : originalDoc?.endsAt
  const workshop = data.workshop !== undefined ? data.workshop : originalDoc?.workshop
  const capacity = data.capacity !== undefined ? data.capacity : originalDoc?.capacity
  const status = data._status !== undefined ? data._status : originalDoc?._status
  if (startsAt && endsAt && new Date(String(endsAt)).getTime() <= new Date(String(startsAt)).getTime()) {
    throw new Error('La fin de la session doit être postérieure au début.')
  }
  if (capacity != null && !isConfirmedCapacity(capacity)) {
    throw new Error('Le nombre de participants doit être un entier supérieur à zéro.')
  }
  if (status === 'published') {
    if (!startsAt || !endsAt || !workshop) {
      throw new Error('Une session publiée doit avoir un atelier, un début et une fin.')
    }
    if (capacity != null && !isConfirmedCapacity(capacity)) {
      throw new Error('Une session publiée doit indiquer un nombre entier de participants, ou laisser ce champ vide.')
    }
  }
  return data
}

export const Sessions: CollectionConfig = {
  slug: 'sessions',
  labels: { singular: 'Date d’atelier', plural: 'Dates d’ateliers' },
  admin: {
    useAsTitle: 'startsAt',
    group: 'Ateliers et inscriptions',
    defaultColumns: ['workshop', 'startsAt', 'capacity', 'state', '_status'],
  },
  versions: { drafts: true },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: publishedOrStaff,
    update: isStaff,
  },
  hooks: {
    beforeChange: [rememberManualFull, guardSession],
    afterChange: [
      (async ({ doc, previousDoc, req, context }) => {
        if (!doc?.id || context?.availabilitySync) return doc
        const capacityChanged = previousDoc && doc.capacity !== previousDoc.capacity
        const reopened = previousDoc?.state === 'cancelled' && doc.state !== 'cancelled'
        if (capacityChanged || reopened) {
          await syncSessionAvailability(req.payload, doc.id)
        }
        return doc
      }) as CollectionAfterChangeHook,
    ],
    afterRead: [
      (async ({ doc, req, context }) => {
        if (!doc?.id || context?.skipRemainingSeats) return doc
        if (!req.user) return doc
        try {
          doc.remainingSeats = await getRemainingSeats(req.payload, doc.id)
        } catch {
          doc.remainingSeats = null
        }
        return doc
      }) as CollectionAfterReadHook,
    ],
  },
  fields: [
    {
      name: 'workshop',
      label: 'Atelier',
      type: 'relationship',
      relationTo: 'workshops',
      required: true,
    },
    {
      name: 'remainingSeats',
      label: 'Places restantes',
      type: 'number',
      virtual: true,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Calculé automatiquement.',
      },
    },
    {
      name: 'reservations',
      label: 'Réservations',
      type: 'join',
      collection: 'reservations',
      on: 'session',
      admin: {
        defaultColumns: [
          'lastName',
          'firstName',
          'participants',
          'status',
          'balanceCents',
        ],
        description: 'Inscriptions liées à cette session.',
      },
    },
    {
      name: 'startsAt',
      label: 'Début',
      type: 'date',
      required: true,
      admin: {
        date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeFormat: 'HH:mm' },
        description: 'Heure de Paris. La session n’apparaît au public que si elle est publiée, à venir, visible et non annulée.',
      },
    },
    {
      name: 'visibleOnSite',
      label: 'Afficher sur le site',
      type: 'checkbox',
      defaultValue: true,
      admin: { description: 'Décochez pour une privatisation ou une date réservée à votre tableau de bord. Les visiteurs ne la verront pas.' },
    },
    {
      name: 'endsAt',
      label: 'Fin',
      type: 'date',
      required: true,
      admin: { date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeFormat: 'HH:mm' } },
      validate: (value: Date | string | null | undefined, { siblingData }: { siblingData: { startsAt?: string } }) => {
        if (!value || !siblingData.startsAt) return true
        if (new Date(String(value)).getTime() <= new Date(siblingData.startsAt).getTime()) {
          return 'La fin doit être postérieure au début.'
        }
        return true
      },
    },
    {
      name: 'capacity',
      label: 'Nombre maximum de participants',
      type: 'number',
      min: 1,
      admin: { description: 'Nombre de places.' },
      validate: (value: number | null | undefined) => {
        if (value == null) return true
        if (!Number.isInteger(value) || value < 1) return 'Indiquez un nombre entier de participants, au moins 1.'
        return true
      },
    },
    { name: 'place', label: 'Lieu', type: 'text' },
    {
      name: 'closure',
      type: 'ui',
      admin: {
        components: { Field: './components/admin/CloseSession#CloseSession' },
      },
    },
    {
      name: 'state',
      label: 'État',
      type: 'select',
      required: true,
      defaultValue: 'scheduled',
      options: [
        { label: 'Ouverte', value: 'scheduled' },
        { label: 'Complète', value: 'full' },
        { label: 'Annulée', value: 'cancelled' },
      ],
      admin: {
        components: {
          Field: './components/admin/CloseSession#SessionFlagKeeper',
          Cell: './components/admin/CloseSession#ClosureCell',
        },
      },
    },
    {
      name: 'manualFull',
      label: 'Fermée à la main',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        components: { Field: './components/admin/CloseSession#SessionFlagKeeper' },
      },
    },
  ],
}
