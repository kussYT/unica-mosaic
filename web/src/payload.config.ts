import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { fr } from '@payloadcms/translations/languages/fr'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Appearances } from './collections/Appearances'
import { GiftCards } from './collections/GiftCards'
import { EditorialPages } from './collections/EditorialPages'
import { Courriers } from './globals/Courriers'
import { GiftShop } from './globals/GiftShop'
import { CoursPage } from './globals/CoursPage'
import { ReservationSettings } from './globals/ReservationSettings'
import { Media } from './collections/Media'
import { Orders } from './collections/Orders'
import { Products } from './collections/Products'
import { Realisations } from './collections/Realisations'
import { Reservations } from './collections/Reservations'
import { Sessions } from './collections/Sessions'
import { Users } from './collections/Users'
import { Workshops } from './collections/Workshops'
import { databaseTargetError } from './lib/database-target'
import { IMAGE_MAX_BYTES, IMAGE_REQUEST_LIMIT_BYTES } from './lib/optimize-upload'
import { migrations } from './migrations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const databaseUrl = process.env.DATABASE_URL || ''
const databaseFailure = databaseTargetError(databaseUrl, process.env.UNICA_RUNTIME, process.env.NODE_ENV)
if (databaseFailure) throw new Error(databaseFailure)

export default buildConfig({
  admin: {
    user: Users.slug,
    theme: 'light',
    components: {
      beforeNavLinks: ['./components/admin/StoreNavigation#StoreNavigation'],
      views: {
        dashboard: { Component: './components/admin/MarieDashboard#MarieDashboard' },
        client: {
          Component: './components/admin/ClientView#ClientView',
          path: '/clients/:id',
          exact: true,
          meta: { title: 'Fiche client' },
        },
        magasin: {
          Component: './components/admin/StoreView#StoreView',
          path: '/magasin',
          exact: true,
          meta: { title: 'En magasin' },
        },
        calendrier: {
          Component: './components/admin/RegistrantsCalendar#RegistrantsCalendar',
          path: '/calendrier',
          exact: true,
          meta: { title: 'Calendrier des inscrits' },
        },
      },
      graphics: {
        Logo: './components/admin/UnicaGraphics#UnicaLogo',
        Icon: './components/admin/UnicaGraphics#UnicaIcon',
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: '— UNICA',
    },
  },
  collections: [Users, Media, Workshops, Sessions, Reservations, Realisations, Products, Orders, Appearances, GiftCards],
  globals: [...EditorialPages, Courriers, ReservationSettings, CoursPage, GiftShop],
  i18n: {
    supportedLanguages: { fr },
    fallbackLanguage: 'fr',
  },
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: databaseUrl,
    },
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
    prodMigrations: migrations,
  }),
  sharp,
  upload: {
    abortOnLimit: true,
    responseOnLimit: 'Ce fichier dépasse 50 Mo. Réduisez la photo avant de l’importer. Les vidéos restent limitées à 30 Mo.',
    limits: { fileSize: IMAGE_MAX_BYTES },
    requestSizeLimit: IMAGE_REQUEST_LIMIT_BYTES,
  },
  plugins: [],
})
