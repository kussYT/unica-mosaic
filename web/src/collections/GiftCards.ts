import type { CollectionBeforeChangeHook, CollectionConfig, Endpoint, PayloadRequest } from 'payload'

import { isAdmin, isStaff, userRole } from '../access/roles'
import { giftCardPdfBytes, GiftCardDeliveryError, resendGiftCardPdf, type GiftCardPdfSource } from '../lib/gift-card-delivery'
import { generateGiftCardCode } from '../lib/gift-card-code'

const cents = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) ? value : null)

const allocateCode: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  if (!data) return data
  if (operation === 'create') {
    const requested = typeof data.code === 'string' ? data.code.trim() : ''
    if (requested) {
      const existing = await req.payload.find({
        collection: 'gift-cards' as 'reservations',
        limit: 1,
        depth: 0,
        overrideAccess: true,
        where: { code: { equals: requested } },
      })
      if (existing.docs.length > 0) throw new Error('Ce code est déjà utilisé.')
      data.code = requested
    } else {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = generateGiftCardCode()
        const existing = await req.payload.find({
          collection: 'gift-cards' as 'reservations',
          limit: 1,
          depth: 0,
          overrideAccess: true,
          where: { code: { equals: code } },
        })
        if (existing.docs.length === 0) {
          data.code = code
          break
        }
      }
    }
    if (!data.code) throw new Error('Impossible de préparer un code cadeau. Réessayez.')
  } else if (originalDoc?.code) {
    data.code = originalDoc.code
  }
  return data
}

const guardGiftCard: CollectionBeforeChangeHook = ({ data, originalDoc, operation, context }) => {
  if (!data) return data

  const initial = cents(data.initialCents !== undefined ? data.initialCents : originalDoc?.initialCents)
  const balance = cents(data.balanceCents !== undefined ? data.balanceCents : originalDoc?.balanceCents)
  if (initial === null || initial < 0 || balance === null || balance < 0) {
    throw new Error('Les montants doivent être des centimes entiers, zéro ou plus.')
  }
  if (balance > initial) throw new Error('Le solde ne peut pas dépasser le montant d’achat.')
  data.initialCents = initial
  data.balanceCents = balance

  if (data.kind === 'amount') data.workshop = null
  if (data.kind === 'workshop' && !data.workshop && !originalDoc?.workshop) {
    throw new Error('Choisissez l’atelier couvert par la carte.')
  }

  if (context?.giftCardCheckout) {
    if (operation !== 'create') throw new Error('Une intention d’achat crée une carte, elle ne la réécrit pas.')
    if (initial < 1) throw new Error('Ce montant n’est pas proposé.')
    data.origin = 'online'
    data.status = 'pending'
    data.purchasedAt = null
    data.balanceCents = initial
    data.redemptions = []
    data.deliveries = []
    return data
  }

  if (context?.giftCardActivate) {
    if (originalDoc?.status !== 'pending' || originalDoc?.origin !== 'online') {
      throw new Error('Seule une carte en attente de paiement Stripe peut être activée.')
    }
    if (initial < 1) throw new Error('Une carte active doit avoir un montant.')
    if (!data.stripeCheckoutSessionId && !originalDoc.stripeCheckoutSessionId) {
      throw new Error('La référence Stripe manque.')
    }
    data.origin = 'online'
    data.status = 'active'
    data.balanceCents = initial
    data.initialCents = initial
    data.code = originalDoc.code
    return data
  }

  if (context?.giftCardSession) {
    if (originalDoc?.status !== 'pending') {
      throw new Error('La référence Stripe se pose sur une carte en attente de paiement.')
    }
    data.status = 'pending'
    data.origin = 'online'
    data.balanceCents = originalDoc.balanceCents
    data.initialCents = originalDoc.initialCents
    data.redemptions = originalDoc.redemptions
    return data
  }

  if (context?.giftCardCancel) {
    if (originalDoc?.status !== 'pending') {
      throw new Error('Seule une carte en attente de paiement peut être annulée ainsi.')
    }
    data.status = 'cancelled'
    data.balanceCents = originalDoc.balanceCents
    data.initialCents = originalDoc.initialCents
    return data
  }

  if (operation === 'update' && originalDoc) {
    data.balanceCents = originalDoc.balanceCents
    data.redemptions = originalDoc.redemptions
    data.stripeCheckoutSessionId = originalDoc.stripeCheckoutSessionId
    data.stripePaymentIntentId = originalDoc.stripePaymentIntentId
    if ((originalDoc.origin === 'online' || data.origin === 'online') && data.status === 'active' && originalDoc.status !== 'active') {
      throw new Error('Une carte en ligne devient active seulement après le paiement Stripe.')
    }
  }

  if (operation === 'create') {
    if (data.origin === 'online') {
      throw new Error('Une carte en ligne est créée par le paiement, pas à la main.')
    }
    data.origin = 'manual'
    data.balanceCents = initial
    data.redemptions = []
  }

  if (data.status === 'active' && initial < 1) {
    throw new Error('Une carte active doit avoir un montant.')
  }

  return data
}

const cardSource = (doc: Record<string, unknown> | null | undefined): GiftCardPdfSource | null => {
  if (!doc || (typeof doc.id !== 'number' && typeof doc.id !== 'string')) return null
  if (typeof doc.code !== 'string' || (doc.theme !== 'kids' && doc.theme !== 'adults')) return null
  return {
    id: doc.id,
    code: doc.code,
    theme: doc.theme,
    fromName: typeof doc.fromName === 'string' ? doc.fromName : null,
    recipientName: typeof doc.recipientName === 'string' ? doc.recipientName : null,
    expiresAt: typeof doc.expiresAt === 'string' ? doc.expiresAt : null,
    initialCents: typeof doc.initialCents === 'number' ? doc.initialCents : null,
  }
}

async function staffCard(req: PayloadRequest) {
  if (!userRole(req.user)) return null
  const raw = req.routeParams?.id
  const id = typeof raw === 'string' || typeof raw === 'number' ? raw : ''
  if (!id) return null
  const doc = await (req.payload as unknown as {
    findByID: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>
  }).findByID({
    collection: 'gift-cards',
    id,
    depth: 0,
    user: req.user,
    overrideAccess: false,
  }).catch(() => null)
  return cardSource(doc)
}

const downloadPdf: Endpoint = {
  path: '/pdf/:id',
  method: 'get',
  handler: async (req) => {
    const card = await staffCard(req)
    if (!card) return Response.json({ message: 'Carte introuvable.' }, { status: 404 })
    try {
      const bytes = await giftCardPdfBytes(card)
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="carte-cadeau-${card.id}.pdf"`,
        },
      })
    } catch (error) {
      const message = error instanceof GiftCardDeliveryError
        ? error.message
        : 'Le PDF n’a pas pu être préparé. Le code de la carte n’a pas changé.'
      return Response.json({ message }, { status: 501 })
    }
  },
}

const resendPdf: Endpoint = {
  path: '/renvoi-pdf/:id',
  method: 'post',
  handler: async (req) => {
    const card = await staffCard(req)
    if (!card) return Response.json({ message: 'Carte introuvable.' }, { status: 404 })
    const result = await resendGiftCardPdf(card)
    if (result.sent) {
      return Response.json({ message: 'PDF renvoyé. Le code est inchangé.' })
    }
    return Response.json({ message: result.reason }, { status: 501 })
  },
}

const euros = {
  components: {
    Field: './components/admin/EurosField#EurosField',
    Cell: './components/admin/EurosField#EurosCell',
  },
}

export const GiftCards: CollectionConfig = {
  slug: 'gift-cards',
  labels: { singular: 'Carte cadeau', plural: 'Cartes cadeaux' },
  admin: {
    useAsTitle: 'code',
    group: 'Cartes cadeaux',
    defaultColumns: ['code', 'recipientName', 'fromName', 'initialCents', 'balanceCents', 'status', 'expiresAt'],
    description: 'Carte cadeau distincte du bon cadeau saisi sur une réservation. Le code n’est pas public.',
    listSearchableFields: ['code', 'buyerName', 'recipientName', 'fromName'],
    components: {
      beforeListTable: ['./components/admin/GiftCardListIntro#GiftCardListIntro'],
      edit: {
        beforeDocumentControls: ['./components/admin/GiftCardDocumentActions#GiftCardDocumentActions'],
      },
    },
  },
  endpoints: [downloadPdf, resendPdf],
  access: {
    create: isStaff,
    delete: isAdmin,
    read: isStaff,
    update: isStaff,
  },
  hooks: {
    beforeChange: [allocateCode, guardGiftCard],
  },
  fields: [
    {
      name: 'code',
      label: 'Code',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        description: 'Visible ici pour Marie. Jamais sur une page publique.',
      },
    },
    {
      name: 'theme',
      label: 'Univers',
      type: 'select',
      required: true,
      options: [
        { label: 'Enfants', value: 'kids' },
        { label: 'Adultes', value: 'adults' },
      ],
    },
    {
      name: 'kind',
      label: 'Type',
      type: 'select',
      required: true,
      options: [
        { label: 'Atelier', value: 'workshop' },
        { label: 'Montant', value: 'amount' },
      ],
    },
    {
      name: 'workshop',
      label: 'Atelier',
      type: 'relationship',
      relationTo: 'workshops',
      admin: { description: 'Seulement si le type est Atelier.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'initialCents',
          label: 'Montant d’achat',
          type: 'number',
          required: true,
          min: 0,
          defaultValue: 0,
          admin: { components: euros.components },
        },
        {
          name: 'balanceCents',
          label: 'Solde',
          type: 'number',
          required: true,
          min: 0,
          defaultValue: 0,
          admin: {
            readOnly: true,
            components: euros.components,
            description: 'Baisse seulement quand une utilisation est confirmée.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'buyerName', label: 'Acheteur', type: 'text' },
        { name: 'buyerEmail', label: 'E-mail de l’acheteur', type: 'email' },
        { name: 'fromName', label: 'Offert par', type: 'text' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'recipientName', label: 'Bénéficiaire', type: 'text' },
        { name: 'deliveryEmail', label: 'E-mail d’envoi', type: 'email' },
      ],
    },
    {
      name: 'message',
      label: 'Message',
      type: 'textarea',
      admin: { description: 'Non imprimé sur le PDF officiel.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'purchasedAt', label: 'Achat confirmé', type: 'date', admin: { readOnly: true } },
        {
          name: 'expiresAt',
          label: 'Date de validité',
          type: 'date',
          admin: { description: 'Vide tant que la durée n’est pas réglée.' },
        },
      ],
    },
    {
      name: 'status',
      label: 'Statut',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Brouillon', value: 'draft' },
        { label: 'Paiement en cours', value: 'pending' },
        { label: 'Active', value: 'active' },
        { label: 'Utilisée', value: 'redeemed' },
        { label: 'Expirée', value: 'expired' },
        { label: 'Remboursée', value: 'refunded' },
        { label: 'Annulée', value: 'cancelled' },
      ],
    },
    {
      name: 'origin',
      label: 'Origine',
      type: 'select',
      required: true,
      defaultValue: 'manual',
      options: [
        { label: 'En ligne', value: 'online' },
        { label: 'Saisie à l’atelier', value: 'manual' },
      ],
    },
    {
      name: 'stripeCheckoutSessionId',
      label: 'Référence Stripe',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, description: 'Session de paiement. Sert à ne pas créer la carte deux fois.' },
    },
    {
      name: 'stripePaymentIntentId',
      label: 'Paiement Stripe',
      type: 'text',
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'redemptions',
      label: 'Utilisations',
      type: 'array',
      admin: { readOnly: true, description: 'Écrit quand l’utilisation est confirmée. Un remboursement de réservation ne recrédite pas la carte.' },
      fields: [
        { name: 'usedAt', label: 'Date', type: 'date', required: true },
        { name: 'reservation', label: 'Réservation', type: 'relationship', relationTo: 'reservations' },
        {
          name: 'cents',
          label: 'Montant utilisé',
          type: 'number',
          required: true,
          min: 1,
          admin: { components: euros.components },
        },
        { name: 'note', label: 'Note interne', type: 'text' },
      ],
    },
    {
      name: 'deliveries',
      label: 'Envois',
      type: 'array',
      admin: { description: 'Une ligne « envoyé » seulement après une vraie réponse d’envoi.' },
      fields: [
        { name: 'sentAt', label: 'Date', type: 'date', required: true },
        { name: 'recipient', label: 'Destinataire', type: 'email', required: true },
        {
          name: 'status',
          label: 'Statut d’envoi',
          type: 'select',
          required: true,
          defaultValue: 'pending',
          options: [
            { label: 'En attente', value: 'pending' },
            { label: 'Envoyé', value: 'sent' },
            { label: 'Échec', value: 'failed' },
          ],
        },
        { name: 'resendId', label: 'Identifiant d’envoi', type: 'text' },
      ],
    },
  ],
}
