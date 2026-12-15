import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

export const GiftShop: GlobalConfig = {
  slug: 'gift-shop',
  label: 'Vente des cartes',
  admin: { group: 'Cartes cadeaux' },
  access: {
    read: isStaff,
    update: isStaff,
  },
  fields: [
    {
      name: 'enabled',
      label: 'Proposer les cartes cadeaux sur le site',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Laisser décoché. Aucun lien ni page publique tant que ce n’est pas activé.',
      },
    },
    {
      name: 'amounts',
      label: 'Montants proposés',
      type: 'array',
      admin: { description: 'En euros. Laisser vide tant que les montants ne sont pas validés.' },
      fields: [
        {
          name: 'cents',
          label: 'Montant',
          type: 'number',
          min: 0,
          required: true,
          admin: {
            components: {
              Field: './components/admin/EurosField#EurosField',
              Cell: './components/admin/EurosField#EurosCell',
            },
          },
        },
      ],
    },
    {
      name: 'workshopCards',
      label: 'Cartes pour un atelier précis',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'amountCards',
      label: 'Cartes à montant libre',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'validity',
      label: 'Durée de validité',
      type: 'text',
      admin: { description: 'À rédiger. Rien n’est imposé tant que ce champ est vide.' },
    },
    {
      name: 'howToUse',
      label: 'Conditions',
      type: 'textarea',
      admin: { description: 'Texte affiché quand la vente est ouverte. Sans tarif imposé.' },
    },
  ],
}
