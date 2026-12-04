import { existsSync, readFileSync } from 'node:fs'

import { databaseTargetError } from '../src/lib/database-target.ts'

type Env = Record<string, string | undefined>

const read = (env: Env, key: string) => env[key]?.trim() ?? ''

const siteOrigin = (env: Env) => {
  const raw = read(env, 'SITE_URL') || read(env, 'NEXT_PUBLIC_SITE_URL')
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

export function receptionGaps(env: Env): string[] {
  const gaps: string[] = []
  const runtime = read(env, 'UNICA_RUNTIME')
  const nodeEnv = read(env, 'NODE_ENV')
  const databaseUrl = read(env, 'DATABASE_URL')

  if (runtime !== 'production') gaps.push('UNICA_RUNTIME doit valoir production.')
  if (nodeEnv !== 'production') gaps.push('NODE_ENV doit valoir production.')
  const databaseFailure = databaseTargetError(databaseUrl, 'production', nodeEnv || 'production')
  if (!databaseUrl || databaseFailure) {
    gaps.push('DATABASE_URL doit viser unica_mosaic sur 127.0.0.1:5432, sans sortir de la machine.')
  }

  const secret = read(env, 'PAYLOAD_SECRET')
  if (secret.length < 32 || secret.startsWith('remplacer')) {
    gaps.push('PAYLOAD_SECRET doit être une chaîne propre d’au moins 32 caractères.')
  }

  if (!emailOk(read(env, 'PAYLOAD_ADMIN_EMAIL'))) gaps.push('PAYLOAD_ADMIN_EMAIL manque.')
  const password = read(env, 'PAYLOAD_ADMIN_PASSWORD')
  if (password.length < 12 || password === 'change-me') {
    gaps.push('PAYLOAD_ADMIN_PASSWORD doit compter au moins 12 caractères.')
  }

  const origin = siteOrigin(env)
  if (!origin) gaps.push('SITE_URL ou NEXT_PUBLIC_SITE_URL doit être une adresse https du domaine.')

  const stripeKey = read(env, 'STRIPE_SECRET_KEY')
  const live = stripeKey.startsWith('sk_live_')
  const test = stripeKey.startsWith('sk_test_')
  if (!live && !test) gaps.push('STRIPE_SECRET_KEY doit commencer par sk_test_ ou sk_live_.')
  if (live && read(env, 'STRIPE_ALLOW_LIVE') !== 'true') {
    gaps.push('STRIPE_ALLOW_LIVE doit valoir true pour une clé sk_live_.')
  }

  const workshopHook = read(env, 'STRIPE_WEBHOOK_SECRET')
  const kitHook = read(env, 'STRIPE_PRODUCT_WEBHOOK_SECRET')
  if (!workshopHook.startsWith('whsec_')) gaps.push('STRIPE_WEBHOOK_SECRET manque pour les ateliers.')
  if (!kitHook.startsWith('whsec_')) gaps.push('STRIPE_PRODUCT_WEBHOOK_SECRET manque pour les kits.')
  if (workshopHook && kitHook && workshopHook === kitHook) {
    gaps.push('Les deux secrets webhook Stripe doivent être différents.')
  }

  if (!read(env, 'RESEND_API_KEY').startsWith('re_')) gaps.push('RESEND_API_KEY manque.')
  const from = read(env, 'BOOKING_FROM_EMAIL') || read(env, 'CONTACT_FROM_EMAIL')
  if (!emailOk(from)) gaps.push('BOOKING_FROM_EMAIL ou CONTACT_FROM_EMAIL manque.')
  if (!emailOk(read(env, 'BOOKING_NOTIFY_EMAIL'))) gaps.push('BOOKING_NOTIFY_EMAIL manque.')
  if (!emailOk(read(env, 'CONTACT_FROM_EMAIL'))) gaps.push('CONTACT_FROM_EMAIL manque.')
  if (!emailOk(read(env, 'CONTACT_TO_EMAIL'))) gaps.push('CONTACT_TO_EMAIL manque.')

  const publicOrigin = read(env, 'CONTACT_PUBLIC_ORIGIN')
  if (!origin || publicOrigin !== origin) {
    gaps.push('CONTACT_PUBLIC_ORIGIN doit être exactement l’adresse https du site.')
  }

  return gaps
}

const fixture: Env = {
  UNICA_RUNTIME: 'production',
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://unica:secret@127.0.0.1:5432/unica_mosaic',
  PAYLOAD_SECRET: 'abcdefghijklmnopqrstuvwxyz012345',
  PAYLOAD_ADMIN_EMAIL: 'marie@exemple.fr',
  PAYLOAD_ADMIN_PASSWORD: 'motdepasse12xx',
  SITE_URL: 'https://atelier.exemple.fr',
  STRIPE_SECRET_KEY: 'sk_live_exemple',
  STRIPE_ALLOW_LIVE: 'true',
  STRIPE_WEBHOOK_SECRET: 'whsec_atelier',
  STRIPE_PRODUCT_WEBHOOK_SECRET: 'whsec_kit',
  RESEND_API_KEY: 're_exemple',
  BOOKING_FROM_EMAIL: 'atelier@exemple.fr',
  BOOKING_NOTIFY_EMAIL: 'marie@exemple.fr',
  CONTACT_FROM_EMAIL: 'atelier@exemple.fr',
  CONTACT_TO_EMAIL: 'marie@exemple.fr',
  CONTACT_PUBLIC_ORIGIN: 'https://atelier.exemple.fr',
}

const selfTest = () => {
  const ready = receptionGaps(fixture)
  const empty = receptionGaps({})
  const sameHook = receptionGaps({ ...fixture, STRIPE_WEBHOOK_SECRET: 'whsec_kit' })
  const remote = receptionGaps({
    ...fixture,
    DATABASE_URL: 'postgresql://unica:secret@51.210.244.3:5432/unica_mosaic',
  })
  const preview = receptionGaps({
    ...fixture,
    DATABASE_URL: 'postgresql://unica:secret@127.0.0.1:5432/unica_mosaic_preview',
  })
  if (ready.length !== 0) throw new Error(`Le jeu complet est refusé : ${ready.join(' | ')}`)
  if (empty.length < 10) throw new Error('Un environnement vide passe le contrôle.')
  if (sameHook.length === 0) throw new Error('Deux webhooks identiques sont acceptés.')
  if (remote.length === 0) throw new Error('Une base distante est acceptée.')
  if (preview.length === 0) throw new Error('La base de préproduction est acceptée.')
}

const loadEnvFile = () => {
  const path = new URL('../.env', import.meta.url)
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

const report = (env: Env) => {
  const gaps = receptionGaps(env)
  const origin = siteOrigin(env) || 'https://LE-DOMAINE'
  console.log('Contrôle de réception UNICA. Aucune valeur secrète n’est affichée.')
  if (read(env, 'STRIPE_SECRET_KEY').startsWith('sk_test_')) {
    console.log('Stripe est en clé de test : les cartes réelles ne seront pas encaissées.')
  }
  console.log(`Webhook ateliers : ${origin}/api/stripe/webhook`)
  console.log(`Webhook kits : ${origin}/api/stripe/product-webhook`)
  console.log('Événements : checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired.')
  if (gaps.length === 0) {
    console.log('Prêt à recevoir les clés déjà présentes dans l’environnement.')
    return 0
  }
  for (const gap of gaps) console.log(`- ${gap}`)
  return 1
}

const executed = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/check-reception.ts')
if (executed) {
  selfTest()
  loadEnvFile()
  process.exit(report(process.env))
}
