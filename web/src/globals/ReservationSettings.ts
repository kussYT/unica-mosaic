import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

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
  ],
}
