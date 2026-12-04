import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'

import { isAdmin, isStaff } from '../access/roles'
import { orderResendEndpoint } from '../lib/resend-email'

const asInt = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) ? value : null

const guardOrder: CollectionBeforeChangeHook = ({ data, originalDoc, operation, context }) => {
  if (!data) return data

  if (context?.kitCheckout) {
    if (operation !== 'create') throw new Error('Contexte de création invalide.')
    data.paymentStatus = 'pending'
    data.customerEmailSent = false
    data.staffEmailSent = false
    data.exceptionReason = null
    data.paidAt = null
    data.stripePaymentIntentId = null
  } else if (context?.kitOrderWrite) {
    if (data.paymentStatus === 'paid' || data.paymentStatus === 'exception') {
      throw new Error('Seul l’encaissement Stripe confirme ou écarte une commande.')
    }
    if (originalDoc?.paymentStatus === 'paid' || originalDoc?.paymentStatus === 'exception') {
      data.paymentStatus = originalDoc.paymentStatus
      data.exceptionReason = originalDoc.exceptionReason
      data.paidAt = originalDoc.paidAt
    }
    if (originalDoc) {
      data.product = originalDoc.product
      data.quantity = originalDoc.quantity
      data.amountCents = originalDoc.amountCents
    }
  } else if (operation === 'create') {
    throw new Error('Une commande de kit est ouverte par le paiement en ligne, pas à la main.')
  } else if (originalDoc) {
    data.product = originalDoc.product
    data.quantity = originalDoc.quantity
    data.amountCents = originalDoc.amountCents
    data.paymentStatus = originalDoc.paymentStatus
    data.exceptionReason = originalDoc.exceptionReason
    data.stripeCheckoutSessionId = originalDoc.stripeCheckoutSessionId
    data.stripePaymentIntentId = originalDoc.stripePaymentIntentId
    data.customerEmailSent = originalDoc.customerEmailSent
    data.staffEmailSent = originalDoc.staffEmailSent
    data.emailsStartedAt = originalDoc.emailsStartedAt
    data.paidAt = originalDoc.paidAt
  }

  const quantity = asInt(data.quantity !== undefined ? data.quantity : originalDoc?.quantity)
  const amount = asInt(data.amountCents !== undefined ? data.amountCents : originalDoc?.amountCents)
  if (quantity === null || quantity < 1) throw new Error('La quantité doit être un entier supérieur à zéro.')
  if (amount === null || amount < 1) throw new Error('Le montant doit être un entier de centimes supérieur à zéro.')
  return data
}

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Commande', plural: 'Commandes' },
  admin: {
    useAsTitle: 'lastName',
    components: {
      edit: { beforeDocumentControls: ['./components/admin/ResendEmailControl#ResendOrderEmail'] },
    },
    group: 'Boutique',
    defaultColumns: ['lastName', 'firstName', 'product', 'quantity', 'amountCents', 'paymentStatus'],
    description:
      'Une commande pour un kit Mosaic Kids. Paiement intégral du prix enregistré, sans acompte et sans montant de livraison. La quantité est retenue pendant le Checkout Stripe, puis libérée s’il expire ou s’il est annulé. La commande n’est acceptée qu’après paiement Stripe. Le stock baisse à ce moment-là. Remise à confirmer avec l’atelier.',
  },
  access: {
    create: isAdmin,
    delete: isAdmin,
    read: isStaff,
    update: isStaff,
  },
  endpoints: [orderResendEndpoint],
  hooks: { beforeChange: [guardOrder] },
  fields: [
    {
      name: 'product',
      label: 'Produit',
      type: 'relationship',
      relationTo: 'products',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'quantity',
      label: 'Quantité',
      type: 'number',
      required: true,
      min: 1,
      admin: { readOnly: true, description: 'Nombre de pièces du même kit. Un seul produit par commande.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'firstName', label: 'Prénom', type: 'text', required: true },
        { name: 'lastName', label: 'Nom', type: 'text', required: true },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'email', label: 'E-mail', type: 'email', required: true },
        { name: 'phone', label: 'Téléphone', type: 'text', required: true },
      ],
    },
    {
      name: 'amountCents',
      label: 'Montant (centimes)',
      type: 'number',
      required: true,
      min: 1,
      admin: {
        readOnly: true,
        description: 'Prix du kit déjà enregistré, multiplié par la quantité. Aucun frais de livraison n’est inclus.',
      },
    },
    {
      name: 'paymentStatus',
      label: 'Statut de paiement',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'En attente de paiement', value: 'pending' },
        { label: 'Payé — commande acceptée', value: 'paid' },
        { label: 'Non abouti', value: 'failed' },
        { label: 'Paiement reçu, commande non acceptée', value: 'exception' },
      ],
      admin: {
        readOnly: true,
        description: 'Payé seulement après un paiement Stripe réussi et une baisse de stock réelle.',
      },
    },
    {
      name: 'exceptionReason',
      label: 'Motif si la commande n’est pas acceptée',
      type: 'select',
      options: [
        { label: 'Stock insuffisant', value: 'stock' },
        { label: 'Montant différent du prix', value: 'amount' },
        { label: 'Kit indisponible', value: 'unavailable' },
        { label: 'Session Stripe inattendue', value: 'session' },
      ],
      admin: { readOnly: true },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'stripeCheckoutSessionId',
          label: 'Stripe Checkout Session',
          type: 'text',
          index: true,
          admin: { readOnly: true },
        },
        {
          name: 'stripePaymentIntentId',
          label: 'Stripe PaymentIntent',
          type: 'text',
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'paidAt',
      label: 'Payée le',
      type: 'date',
      admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'customerEmailSent',
          label: 'E-mail client envoyé',
          type: 'checkbox',
          defaultValue: false,
          admin: { readOnly: true, description: 'Vrai seulement si Resend a accepté le message.' },
        },
        {
          name: 'staffEmailSent',
          label: 'E-mail atelier envoyé',
          type: 'checkbox',
          defaultValue: false,
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'emailsStartedAt',
      label: 'Les deux e-mails envoyés le',
      type: 'date',
      admin: {
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime' },
        description: 'Renseigné seulement lorsque la cliente et l’atelier ont tous les deux reçu le message. Un échec ne bloque pas un nouvel envoi.',
      },
    },
    {
      name: 'adminNote',
      label: 'Note interne',
      type: 'textarea',
    },
  ],
}
