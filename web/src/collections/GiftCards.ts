import type { CollectionBeforeValidateHook, CollectionConfig, Endpoint, PayloadRequest } from 'payload'

import { isAdmin, isStaff, userRole } from '../access/roles'
import { giftCardPdfBytes, GiftCardDeliveryError, resendGiftCardPdf, type GiftCardPdfSource } from '../lib/gift-card-delivery'
import { newGiftCode } from '../lib/gift-card-admin'

const euros = {
  components: {
    Field: './components/admin/EurosField#EurosField',
    Cell: './components/admin/EurosField#EurosCell',
  },
}

const cents = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null)

const prepareCard: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (!data) return data
  const initial = cents(data.initialCents)
  const balance = cents(data.balanceCents)
  if (initial != null && initial < 0) throw new Error('Le montant ne peut pas être négatif.')
  if (balance != null && balance < 0) throw new Error('Le solde ne peut pas être négatif.')
  if (initial != null && balance != null && balance > initial) {
    throw new Error('Le solde ne peut pas dépasser le montant initial.')
  }
  if (operation === 'create' && balance == null && initial != null) data.balanceCents = initial
  if (data.status === 'active' && (initial == null || initial <= 0)) {
    throw new Error('Une carte active doit avoir un montant supérieur à zéro.')
  }
  if (data.kind === 'workshop' && !data.workshop) throw new Error('Choisissez l’atelier de cette carte.')
  if (data.kind === 'amount') data.workshop = null
  if (operation === 'create' && !data.code) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newGiftCode()
      const existing = await (req.payload as unknown as {
        find: (args: Record<string, unknown>) => Promise<{ docs: unknown[] }>
      }).find({
        collection: 'gift-cards',
        depth: 0,
        limit: 1,
        where: { code: { equals: code } },
      })
      if (!existing.docs.length) {
        data.code = code
        break
      }
    }
    if (!data.code) throw new Error('Le code n’a pas pu être créé. Réessayez.')
  }
  if (!data.origin) data.origin = 'manual'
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

export const GiftCards: CollectionConfig = {
  slug: 'gift-cards',
  labels: { singular: 'Carte cadeau', plural: 'Cartes cadeaux' },
  admin: {
    group: 'Cartes cadeaux',
    useAsTitle: 'code',
    description: 'Cartes vendues à l’atelier ou déjà vendues. Les montants sont en euros. Le code n’apparaît pas sur le site.',
    defaultColumns: ['code', 'recipientName', 'fromName', 'initialCents', 'balanceCents', 'status', 'expiresAt'],
    listSearchableFields: ['code', 'buyerName', 'recipientName', 'fromName'],
    components: {
      beforeListTable: ['./components/admin/GiftCardListIntro#GiftCardListIntro'],
      edit: {
        beforeDocumentControls: ['./components/admin/GiftCardDocumentActions#GiftCardDocumentActions'],
      },
    },
  },
  access: {
    create: isStaff,
    delete: isAdmin,
    read: isStaff,
    update: isStaff,
  },
  endpoints: [downloadPdf, resendPdf],
  hooks: { beforeValidate: [prepareCard] },
  fields: [
    { name: 'code', label: 'Code', type: 'text', required: true, unique: true, index: true },
    {
      name: 'theme',
      label: 'Univers graphique',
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
        { label: 'Atelier précis', value: 'workshop' },
        { label: 'Montant libre', value: 'amount' },
      ],
    },
    {
      name: 'workshop',
      label: 'Atelier',
      type: 'relationship',
      relationTo: 'workshops' as 'workshops',
      admin: { condition: (data) => data?.kind === 'workshop' },
    },
    {
      name: 'initialCents',
      label: 'Montant initial',
      type: 'number',
      min: 0,
      required: true,
      admin: { description: 'En euros. Montant d’achat de la carte.', ...euros },
    },
    {
      name: 'balanceCents',
      label: 'Solde',
      type: 'number',
      min: 0,
      required: true,
      admin: { description: 'En euros. Ce qu’il reste sur la carte.', ...euros },
    },
    { name: 'buyerName', label: 'Acheteur', type: 'text' },
    { name: 'recipientName', label: 'Bénéficiaire', type: 'text' },
    {
      name: 'fromName',
      label: 'Offert par',
      type: 'text',
      admin: { description: 'Nom imprimé après « Offert par : ».' },
    },
    { name: 'deliveryEmail', label: 'E-mail du destinataire', type: 'email' },
    {
      name: 'message',
      label: 'Message',
      type: 'textarea',
      admin: { description: 'Non imprimé sur le PDF officiel.' },
    },
    { name: 'purchasedAt', label: 'Date d’achat', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    {
      name: 'expiresAt',
      label: 'Date de validité',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Vide tant que la durée n’est pas choisie.' },
    },
    {
      name: 'status',
      label: 'Statut',
      type: 'select',
      required: true,
      defaultValue: 'draft',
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
      name: 'redemptions',
      label: 'Utilisations',
      type: 'array',
      admin: { description: 'Historique. Une ligne n’est ajoutée qu’au moment de la confirmation.' },
      fields: [
        { name: 'redeemedAt', label: 'Date', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'reservation', label: 'Réservation', type: 'relationship', relationTo: 'reservations' },
        {
          name: 'cents',
          label: 'Montant utilisé',
          type: 'number',
          min: 0,
          admin: { description: 'En euros.', ...euros },
        },
        { name: 'note', label: 'Note interne', type: 'textarea' },
      ],
    },
    {
      name: 'deliveries',
      label: 'Envois',
      type: 'array',
      admin: { description: 'Un envoi n’est marqué réussi qu’après une réponse réelle. Les échecs restent visibles ici.' },
      fields: [
        { name: 'sentAt', label: 'Date', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'recipient', label: 'Destinataire', type: 'text' },
        {
          name: 'status',
          label: 'Résultat',
          type: 'select',
          options: [
            { label: 'En cours', value: 'pending' },
            { label: 'Envoyé', value: 'sent' },
            { label: 'Échec', value: 'failed' },
          ],
        },
        { name: 'providerId', label: 'Identifiant d’envoi', type: 'text' },
      ],
    },
    {
      name: 'stripeCheckoutSessionId',
      label: 'Référence de paiement',
      type: 'text',
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'stripePaymentIntentId',
      label: 'Référence d’encaissement',
      type: 'text',
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}
