import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

/** Vente publique éteinte, aucun montant tant que Marie ne l’a pas saisi. */
export const GiftShop: GlobalConfig = {
  slug: 'gift-shop',
  label: 'Vente des cartes cadeaux',
  access: {
    read: () => true,
    update: isStaff,
  },
  fields: [
    {
      name: 'enabled',
      label: 'Vente ouverte sur le site',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Laisser décoché. Aucun lien ni aucun achat tant que ce n’est pas validé.',
      },
    },
    {
      name: 'homeHighlight',
      label: 'Mettre en avant sur l’accueil',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Décoché par défaut. L’encart n’apparaît que si la vente est aussi ouverte.',
      },
    },
    {
      name: 'amounts',
      label: 'Montants proposés',
      type: 'array',
      defaultValue: [],
      admin: {
        description: 'Liste vide tant qu’aucun tarif n’est validé. Chaque ligne est un montant en euros.',
      },
      fields: [
        {
          name: 'cents',
          label: 'Montant',
          type: 'number',
          required: true,
          min: 1,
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
      name: 'validity',
      label: 'Durée de validité',
      type: 'text',
      defaultValue: '',
      admin: {
        description: 'Texte affiché sur la carte. Laisser vide tant que la durée n’est pas décidée.',
      },
    },
    {
      name: 'howToUse',
      label: 'Comment utiliser la carte',
      type: 'textarea',
      defaultValue: '',
      admin: {
        description: 'Texte du site. Aucun tarif ici.',
      },
    },
  ],
}
