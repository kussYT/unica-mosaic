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
      name: 'minimumCents',
      label: 'Montant libre minimum',
      type: 'number',
      defaultValue: 2000,
      min: 100,
      admin: {
        description: '20 € affichés tant que ce montant n’est pas modifié. La page propose aussi 30, 50, 75 et 100 €, et une saisie libre au-dessus du minimum.',
        components: {
          Field: './components/admin/EurosField#EurosField',
          Cell: './components/admin/EurosField#EurosCell',
        },
      },
    },
    {
      name: 'amounts',
      label: 'Ancienne liste de montants',
      type: 'array',
      defaultValue: [],
      admin: {
        description: 'N’ouvre pas la vente et ne fixe plus les montants. Le site lit le minimum ci-dessus.',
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
        description: '12 mois proposés, non imposés. Texte d’aide seulement : aucune date n’est écrite sur la carte tant que ce champ est vide.',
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
