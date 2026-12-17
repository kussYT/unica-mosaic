import type { GlobalConfig } from 'payload'

import { isStaff } from '../access/roles'
import { kitCustomerBody, kitCustomerSubject, reservationCustomerBody, reservationCustomerSubject } from '../lib/mail-template'

export const Courriers: GlobalConfig = {
  slug: 'courriers',
  label: 'E-mails automatiques',
  admin: {
    group: 'Pages du site',
    description: 'Textes reçus par les clients. Un enregistrement est pris en compte au prochain envoi, sans redéploiement. Les mots entre accolades sont remplacés.',
    components: {
      elements: {
        beforeDocumentControls: ['./components/admin/CourrierTools#CourrierTools'],
      },
    },
  },
  access: { read: isStaff, update: isStaff },
  fields: [
    {
      name: 'reservationSubject',
      label: 'Objet — confirmation de réservation',
      type: 'text',
      required: true,
      defaultValue: reservationCustomerSubject,
    },
    {
      name: 'reservationBody',
      label: 'Message — confirmation de réservation',
      type: 'textarea',
      required: true,
      defaultValue: reservationCustomerBody,
      admin: {
        rows: 14,
        description: 'Mots disponibles : {{prenom}} {{nom}} {{atelier}} {{date}} {{participants}} {{paye}} {{solde}} {{pratiques}}',
      },
    },
    {
      name: 'kitSubject',
      label: 'Objet — commande de kit',
      type: 'text',
      required: true,
      defaultValue: kitCustomerSubject,
    },
    {
      name: 'kitBody',
      label: 'Message — commande de kit',
      type: 'textarea',
      required: true,
      defaultValue: kitCustomerBody,
      admin: {
        rows: 12,
        description: 'Mots disponibles : {{prenom}} {{nom}} {{kit}} {{quantite}} {{paye}}',
      },
    },
  ],
}
