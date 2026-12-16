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
      min: 1,
      admin: {
        description: 'Défaut 20 €. Le serveur refuse toute saisie en dessous, même si le navigateur envoie un autre montant.',
        components: {
          Field: './components/admin/EurosField#EurosField',
          Cell: './components/admin/EurosField#EurosCell',
        },
      },
    },
    {
      name: 'amounts',
      label: 'Raccourcis',
      type: 'array',
      defaultValue: [{ cents: 3000 }, { cents: 5000 }, { cents: 7500 }, { cents: 10000 }],
      admin: {
        description: 'Raccourcis proposés : 30, 50, 75 et 100 €. La saisie libre reste possible à partir du minimum. Une liste vide réaffiche ces quatre raccourcis.',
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
      name: 'validityMonths',
      label: 'Durée de validité (mois)',
      type: 'number',
      defaultValue: 12,
      min: 0,
      admin: {
        description: '12 mois au départ. Marie peut changer ce nombre. 0 ou vide : la carte créée ensuite n’a pas de date d’expiration. Les cartes déjà émises ne sont pas réécrites.',
      },
    },
    {
      name: 'validity',
      label: 'Texte de validité',
      type: 'text',
      defaultValue: '',
      admin: {
        description: 'Texte affiché sur le site. La durée en mois est le champ au-dessus.',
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
