import type { CollectionConfig } from 'payload'
import { publishedOrStaff } from '../access/published'
import { getProductStocks } from '../lib/product-inventory'
import { isAdmin, isStaff, userRole } from '../access/roles'

export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: 'Kit', plural: 'Kits Mosaic Kids' },
  admin: { useAsTitle: 'title', group: 'Boutique', defaultColumns: ['title', 'priceCents', 'availableStock', '_status'] },
  versions: { drafts: true },
  access: { read: publishedOrStaff, create: isStaff, update: isStaff, delete: isAdmin },
  hooks: {
    afterRead: [async ({ doc, req, context }) => {
      if (!userRole(req.user) || context?.skipProductStock || doc._status !== 'published') return doc
      const stocks = await getProductStocks(req.payload, [doc.id])
      return { ...doc, availableStock: stocks.get(doc.id) ?? doc.stock }
    }],
  },
  fields: [
    { name: 'title', label: 'Nom du kit', type: 'text', required: true },
    { name: 'slug', label: 'Adresse du produit', type: 'text', required: true, unique: true,
      validate: (value: unknown) => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || 'Utilisez des lettres minuscules, chiffres et tirets.' },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'contents', label: 'Contenu du kit', type: 'textarea', required: true },
    { name: 'recommendedAge', label: 'Âge conseillé', type: 'text' },
    { name: 'photos', label: 'Photos', type: 'upload', relationTo: 'media', hasMany: true, required: true,
      filterOptions: { mimeType: { contains: 'image/' } } },
    {
      name: 'photosFrame', type: 'ui',
      admin: { components: { Field: './components/admin/PhotoFrame#PhotoFrame' }, custom: { ratio: 4 / 3, many: true } },
    },
    { name: 'photosFrames', type: 'json', admin: { hidden: true } },
    { name: 'priceCents', label: 'Prix', type: 'number', required: true, min: 1,
      admin: {
        components: {
          Field: './components/admin/EurosField#EurosField',
          Cell: './components/admin/EurosField#EurosCell',
        },
      },
      validate: (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 || 'Indiquez un prix en euros.' },
    { name: 'stock', label: 'Stock initial', type: 'number', required: true, min: 0, defaultValue: 0,
      access: { update: () => false },
      admin: { description: 'Saisi à la création. Sur une fiche publiée, ajustez le stock dans « En magasin ».' },
      validate: (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 || 'Indiquez un nombre entier positif ou nul.' },
    { name: 'availableStock', label: 'Stock en rayon', type: 'number', virtual: true, admin: { readOnly: true } },
  ],
}
