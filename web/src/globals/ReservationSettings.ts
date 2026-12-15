import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'
import { defaultArrivalLeadMinutes, defaultArrivalNotice } from '../lib/arrival'

export const ReservationSettings: GlobalConfig = {
  slug: 'reglages-reservation',
  label: 'Réglages des réservations',
  access: {
    read: () => true,
    update: isStaff,
  },
  fields: [
    {
      name: 'onlineFullEnabled',
      label: 'Paiement intégral en ligne',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description: 'Le client règle la totalité par carte. La place n’est confirmée qu’après le paiement Stripe.',
      },
    },
    {
      name: 'depositEnabled',
      label: 'Proposer un acompte',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Laisser décoché. Les anciennes réservations avec acompte restent intactes. Cocher seulement pour reproposer un acompte aux nouvelles réservations.',
      },
    },
    {
      name: 'onSiteEnabled',
      label: 'Autoriser une réservation payée sur place',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Laisser décoché tant que ce n’est pas validé. Une place ainsi réservée est décomptée tout de suite. L’encaissement se confirme ensuite sur la réservation.',
      },
    },
    {
      name: 'arrivalLeadMinutes',
      label: 'Arriver avant le début, en minutes',
      type: 'number',
      defaultValue: defaultArrivalLeadMinutes,
      min: 0,
      max: 180,
      admin: {
        description: 'L’heure affichée est le début de l’atelier moins ce délai, en heure française. 15 minutes : un atelier à 14:00 demande d’arriver à 13:45.',
      },
    },
    {
      name: 'arrivalNotice',
      label: 'Texte — arriver avant l’atelier',
      type: 'textarea',
      defaultValue: defaultArrivalNotice,
      admin: {
        rows: 6,
        description: 'Affiché sur les fiches, avant le paiement, et dans les confirmations. L’heure calculée s’ajoute à part.',
      },
    },
  ],
}
