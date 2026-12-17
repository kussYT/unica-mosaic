import type {
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
} from 'payload'

import { isAdmin, isStaff } from '../access/roles'
import { assertCanOccupy, HOLD_MINUTES } from '../lib/availability'
import { GiftAmountError, remainderAfterGift } from '../lib/gift'
import { notifyManualConfirmation } from '../lib/manual-confirmation'
import { reservationResendEndpoint } from '../lib/resend-email'
import { collectOnSiteEndpoint } from '../lib/onsite-payment'

const sendManualConfirmation: CollectionAfterChangeHook = (args) => notifyManualConfirmation(args)

const money = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

const sessionRef = (value: unknown): number | string | null => {
  if (typeof value === 'number' || typeof value === 'string') return value
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id: unknown }).id
    if (typeof id === 'number' || typeof id === 'string') return id
  }
  return null
}

const occupiesSeats = (status: unknown, heldUntil: unknown) => {
  if (status === 'confirmed') return true
  if (status === 'held') {
    if (!heldUntil) return false
    return new Date(String(heldUntil)).getTime() > Date.now()
  }
  return false
}

const normalizeMoney: CollectionBeforeValidateHook = ({ data, originalDoc }) => {
  if (!data) return data
  const total = money(data.totalCents !== undefined ? data.totalCents : originalDoc?.totalCents) ?? 0
  const deposit = money(data.depositCents !== undefined ? data.depositCents : originalDoc?.depositCents) ?? 0
  const paid = money(data.paidCents !== undefined ? data.paidCents : originalDoc?.paidCents) ?? 0
  const gift = money(data.giftCents !== undefined ? data.giftCents : originalDoc?.giftCents) ?? 0
  const balanceInput = money(data.balanceCents !== undefined ? data.balanceCents : originalDoc?.balanceCents)
  if (total < 0 || deposit < 0 || paid < 0 || gift < 0 || (balanceInput != null && balanceInput < 0)) {
    throw new Error('Les montants ne peuvent pas être négatifs.')
  }
  if (gift > total) {
    throw new Error('Le bon cadeau ne peut pas dépasser le montant total.')
  }
  const previousPaid = money(originalDoc?.paidCents) ?? 0
  const previousTotal = money(originalDoc?.totalCents) ?? 0
  const previousGift = money(originalDoc?.giftCents) ?? 0
  const previousBalance = money(originalDoc?.balanceCents) ?? Math.max(0, previousTotal - previousPaid - previousGift)
  const totalChanged = total !== previousTotal
  const giftChanged = gift !== previousGift
  const balanceChanged = balanceInput != null && balanceInput !== previousBalance
  data.giftCents = gift
  if (balanceChanged && !totalChanged && !giftChanged) {
    data.totalCents = paid + gift + balanceInput
    data.balanceCents = balanceInput
  } else {
    try {
      data.balanceCents = remainderAfterGift(total, paid, gift)
    } catch (error) {
      throw new Error(error instanceof GiftAmountError ? error.message : 'Les montants ne peuvent pas être négatifs.')
    }
  }
  const nextTotal = money(data.totalCents) ?? total
  if (deposit > nextTotal) {
    throw new Error('L’acompte ne peut pas dépasser le montant total.')
  }
  if (paid > nextTotal) {
    throw new Error('Le montant payé ne peut pas dépasser le montant total.')
  }
  return data
}

const guardReservation: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req, context }) => {
  if (!data) return data
  if (!context?.skipCapacityGuard && operation === 'update' && originalDoc) {
    data.confirmationEmailSentAt = originalDoc.confirmationEmailSentAt
    data.customerEmailSent = originalDoc.customerEmailSent
    data.staffEmailSent = originalDoc.staffEmailSent
  }
  if (context?.skipCapacityGuard) return data

  const sessionId = sessionRef(data.session !== undefined ? data.session : originalDoc?.session)
  const participants =
    data.participants !== undefined ? data.participants : originalDoc?.participants
  const status = data.status !== undefined ? data.status : originalDoc?.status
  const heldUntil = data.heldUntil !== undefined ? data.heldUntil : originalDoc?.heldUntil
  const origin = data.origin !== undefined ? data.origin : originalDoc?.origin || 'manual'

  if (!sessionId) throw new Error('Une réservation doit être liée à une session.')
  if (!Number.isInteger(participants) || Number(participants) < 1) {
    throw new Error('Le nombre de participants doit être un entier supérieur à zéro.')
  }

  if (operation === 'create' && !data.origin) data.origin = 'manual'

  if (status === 'held') {
    if (!data.heldUntil && !originalDoc?.heldUntil) {
      data.heldUntil = new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString()
    }
  }

  if (status === 'confirmed') {
    if (!originalDoc?.confirmedAt && !data.confirmedAt) {
      data.confirmedAt = new Date().toISOString()
    }
    if (originalDoc?.status === 'confirmed' && data.status === 'confirmed' && operation === 'update') {
      // déjà confirmée : pas de double confirmation métier
    }
  }

  if (status === 'cancelled' && !data.cancelledAt && !originalDoc?.cancelledAt) {
    data.cancelledAt = new Date().toISOString()
  }

  if (status === 'expired' && !data.expiredAt && !originalDoc?.expiredAt) {
    data.expiredAt = new Date().toISOString()
  }

  if (origin === 'manual' && operation === 'create' && !data.status) {
    data.status = 'confirmed'
  }
  if (operation === 'create') {
    if (data.paymentMode == null) data.paymentMode = origin === 'online' ? undefined : 'none'
    if (data.paymentStatus == null) data.paymentStatus = origin === 'online' ? 'pending' : 'unpaid'
  }

  const nextStatus = data.status !== undefined ? data.status : status
  const nextHeldUntil = data.heldUntil !== undefined ? data.heldUntil : heldUntil
  const willOccupy = occupiesSeats(nextStatus, nextHeldUntil)
  const alreadyOccupies = operation === 'update' && occupiesSeats(originalDoc?.status, originalDoc?.heldUntil)

  if (willOccupy) {
    await assertCanOccupy(
      req.payload,
      sessionId,
      Number(participants),
      operation === 'update' ? originalDoc?.id : undefined,
      { keepOwnHold: alreadyOccupies },
    )
  }

  if (
    operation === 'update' &&
    originalDoc?.status === 'confirmed' &&
    data.status === 'confirmed' &&
    data.confirmedAt &&
    originalDoc.confirmedAt &&
    data.confirmedAt !== originalDoc.confirmedAt
  ) {
    throw new Error('Cette réservation est déjà confirmée.')
  }

  return data
}

export const Reservations: CollectionConfig = {
  slug: 'reservations',
  labels: { singular: 'Réservation', plural: 'Réservations' },
  admin: {
    useAsTitle: 'lastName',
    components: {
      beforeListTable: [
        './components/admin/PaymentReviewAlert#PaymentReviewAlert',
        './components/admin/ReservationMailFilters#ReservationMailFilters',
      ],
      edit: {
        beforeDocumentControls: [
          './components/admin/PaymentReviewAlert#PaymentReviewBanner',
          './components/admin/ReservationClientLink#ReservationClientLink',
          './components/admin/ResendEmailControl#ResendReservationEmail',
          './components/admin/CollectOnSiteButton#CollectOnSiteButton',
        ],
      },
    },
    group: 'Ateliers et inscriptions',
    defaultColumns: [
      'lastName',
      'firstName',
      'session',
      'participants',
      'status',
      'paymentStatus',
      'paidCents',
      'balanceCents',
      'email',
      'customerEmailSent',
    ],
    description:
      'Inscriptions manuelles et réservations en ligne. Les places restantes se calculent depuis les confirmées et les retenues actives. Un montant payé n’est enregistré qu’après encaissement réel.',
  },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: isStaff,
    update: isStaff,
  },
  endpoints: [reservationResendEndpoint, collectOnSiteEndpoint],
  hooks: {
    beforeValidate: [normalizeMoney],
    beforeChange: [guardReservation],
    afterChange: [sendManualConfirmation],
    afterRead: [
      ({ doc }) => {
        if (!doc) return doc
        const paid = typeof doc.paidCents === 'number' ? doc.paidCents : 0
        const total = typeof doc.totalCents === 'number' ? doc.totalCents : 0
        const gift = typeof doc.giftCents === 'number' ? doc.giftCents : 0
        if (typeof doc.paidCents !== 'number') doc.paidCents = paid
        if (typeof doc.balanceCents !== 'number') doc.balanceCents = Math.max(0, total - paid - gift)
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'session',
      label: 'Date',
      type: 'relationship',
      relationTo: 'sessions',
      required: true,
      index: true,
    },
    {
      type: 'row',
      fields: [
        { name: 'firstName', label: 'Prénom', type: 'text', required: true },
        { name: 'lastName', label: 'Nom', type: 'text', admin: { description: 'Facultatif si vous ne l’avez pas.' } },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'email',
          label: 'E-mail',
          type: 'email',
          admin: {
            description: 'Facultatif. Sans adresse, aucun e-mail ne part. Vous pouvez la compléter plus tard, puis enregistrer ou utiliser « Renvoyer l’e-mail ».',
          },
        },
        { name: 'phone', label: 'Téléphone', type: 'text' },
      ],
    },
    {
      name: 'participants',
      label: 'Nombre de participants',
      type: 'number',
      required: true,
      min: 1,
      defaultValue: 1,
      admin: { description: 'Nombre de personnes.' },
      validate: (value: number | null | undefined) => {
        if (!Number.isInteger(value) || Number(value) < 1) return 'Indiquez un nombre entier de participants, au moins 1.'
        return true
      },
    },
    {
      name: 'childFirstNames',
      label: 'Prénoms des enfants',
      type: 'textarea',
      admin: {
        description:
          'Pixel Kids seulement : un prénom par ligne, autant que de places. Vide pour les autres ateliers et pour les réservations déjà enregistrées. Le prénom du parent reste le champ Prénom.',
      },
    },
    {
      name: 'status',
      label: 'Statut',
      type: 'select',
      required: true,
      defaultValue: 'confirmed',
      index: true,
      options: [
        { label: 'Confirmée', value: 'confirmed' },
        { label: 'Annulée', value: 'cancelled' },
        { label: 'En attente', value: 'pending' },
        { label: 'Retenue temporaire', value: 'held' },
        { label: 'Expirée', value: 'expired' },
      ],
      admin: {
        description: 'Confirmée : la place est prise. Annulée : la place est libre.',
      },
    },
    {
      name: 'origin',
      label: 'Origine',
      type: 'select',
      required: true,
      defaultValue: 'manual',
      options: [
        { label: 'Inscription manuelle', value: 'manual' },
        { label: 'Réservation en ligne', value: 'online' },
      ],
      admin: { hidden: true },
    },
    {
      name: 'paymentMode',
      label: 'Mode de paiement choisi',
      type: 'select',
      defaultValue: 'none',
      options: [
        { label: 'Aucun (manuel ou sur place)', value: 'none' },
        { label: 'Acompte en ligne', value: 'deposit' },
        { label: 'Intégralité en ligne', value: 'full' },
      ],
      admin: { description: 'Intégralité en ligne pour une nouvelle réservation Stripe. Les acomptes déjà enregistrés ne sont pas modifiés. Une réservation sur place reste sur « Aucun » et coche « Paiement sur place ».' },
    },
    {
      name: 'payOnSite',
      label: 'Paiement sur place',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Coché pour une réservation confirmée dont l’argent n’est pas passé par Stripe. La place est déjà décomptée. Utiliser le bouton d’encaissement quand Marie a reçu le règlement.',
      },
    },
    {
      name: 'paymentStatus',
      label: 'Statut de paiement',
      type: 'select',
      required: true,
      defaultValue: 'unpaid',
      index: true,
      options: [
        { label: 'Non payé', value: 'unpaid' },
        { label: 'Partiel', value: 'partial' },
        { label: 'Payé', value: 'paid' },
        { label: 'Paiement en cours', value: 'pending' },
        { label: 'Échec', value: 'failed' },
        { label: 'À vérifier', value: 'exception' },
      ],
      admin: {
        description: '« Payé » quand le solde est nul et qu’un montant a été encaissé. « Partiel » quand un montant est encaissé et qu’il reste un solde. Le paiement sur place public et l’acompte ne sont pas concernés.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'totalCents',
          label: 'Montant total',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            description: 'En euros. Ce n’est pas encore le montant payé.',
            components: { Field: './components/admin/EurosField#EurosField', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
        {
          name: 'depositCents',
          label: 'Acompte demandé',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            components: { Field: './components/admin/EurosField#EurosField', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
        {
          name: 'paidCents',
          label: 'Déjà payé',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            description: 'En euros. Vous pouvez le corriger.',
            components: { Field: './components/admin/EurosField#EurosField', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
        {
          name: 'giftCents',
          label: 'Bon cadeau',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            description: 'En euros. Déduit du montant total. Laisser 0 s’il n’y a pas de bon. Un code de carte cadeau s’ajoute à ce montant, sans le remplacer.',
            components: { Field: './components/admin/EurosField#EurosField', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
        {
          name: 'giftCard',
          label: 'Carte cadeau',
          type: 'relationship',
          relationTo: 'gift-cards' as 'sessions',
          admin: {
            readOnly: true,
            description: 'Rempli seulement quand un code a été confirmé. Le bon cadeau saisi à la main reste dans le champ au-dessus.',
          },
        },
        {
          name: 'giftCardCents',
          label: 'Montant de la carte',
          type: 'number',
          min: 0,
          admin: {
            readOnly: true,
            description: 'En euros. Part du bon déjà incluse dans le total, venant de la carte. Vide si aucun code n’a été utilisé.',
            components: { Field: './components/admin/EurosField#EurosReadOnly', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
        {
          name: 'balanceCents',
          label: 'Reste à payer',
          type: 'number',
          min: 0,
          admin: {
            description: 'En euros. Montant total, moins le déjà payé, moins le bon cadeau.',
            components: { Field: './components/admin/EurosField#EurosField', Cell: './components/admin/EurosField#EurosCell' },
          },
        },
      ],
    },
    {
      name: 'staffNote',
      label: 'Note',
      type: 'textarea',
      admin: {
        description: 'Pense-bête pour vous. Il n’est pas envoyé au client.',
      },
    },
    {
      name: 'heldUntil',
      label: 'Expiration de la retenue',
      type: 'date',
      admin: { hidden: true },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'confirmedAt',
          label: 'Confirmée le',
          type: 'date',
          admin: { hidden: true },
        },
        {
          name: 'cancelledAt',
          label: 'Annulée le',
          type: 'date',
          admin: { hidden: true },
        },
        {
          name: 'expiredAt',
          label: 'Expirée le',
          type: 'date',
          admin: { hidden: true },
        },
      ],
    },
    {
      name: 'rescheduleTo',
      label: 'Report prévu vers',
      type: 'relationship',
      relationTo: 'sessions',
      admin: { hidden: true },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'stripeCheckoutSessionId',
          label: 'Stripe Checkout Session',
          type: 'text',
          index: true,
          admin: { readOnly: true, hidden: true },
        },
        {
          name: 'stripePaymentIntentId',
          label: 'Stripe PaymentIntent',
          type: 'text',
          admin: { readOnly: true, hidden: true },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'customerEmailSent',
          label: 'Confirmation envoyée',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            readOnly: true,
            description: 'Coché quand le client a reçu la confirmation. Décoché : elle n’est pas encore partie.',
          },
        },
        {
          name: 'staffEmailSent',
          label: 'Notification Marie envoyée',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            hidden: true,
          },
        },
      ],
    },
    {
      name: 'confirmationEmailSentAt',
      label: 'Les deux e-mails envoyés le',
      type: 'date',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'adminNote',
      label: 'Suivi interne',
      type: 'textarea',
      admin: { description: 'Messages automatiques du suivi. Le pense-bête est le champ Note.' },
    },
  ],
}
