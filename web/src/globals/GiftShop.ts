import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'

/** Réglages publics de la vente. La collection, le webhook et le débit sont sur feat/gift-cards-backend. */
export const GiftShop: GlobalConfig = {
  slug: 'gift-shop',
  label: 'Cartes cadeaux',
  access: { read: () => true, update: isStaff },
  fields: [
    {
      name: 'enabled',
      label: 'Ouvrir la vente sur le site',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Décoché : aucun lien dans le menu, et la page publique reste invisible. Aucun montant n’est proposé tant que la liste ci-dessous est vide.',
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
      admin: { description: 'Laisser vide tant que les montants ne sont pas validés. Aucun prix n’est affiché si la liste est vide.' },
      fields: [
        {
          name: 'cents',
          label: 'Montant',
          type: 'number',
          min: 1,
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
      name: 'validity',
      label: 'Validité',
      type: 'text',
      admin: { description: 'Laisser vide tant que la durée n’est pas décidée. Rien n’est imposé par le site.' },
    },
    {
      name: 'howToUse',
      label: 'Comment l’utiliser',
      type: 'textarea',
      admin: { description: 'Texte affiché sur la page, sans tarif. Laisser vide pour masquer le bloc.' },
    },
  ],
}
