import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { databaseTargetError } from '../src/lib/database-target.ts'

const databaseUrl = process.env.DATABASE_URL || ''
const databaseFailure = databaseTargetError(databaseUrl, process.env.UNICA_RUNTIME, process.env.NODE_ENV)
if (databaseFailure) throw new Error(databaseFailure)

if (process.env.NODE_ENV === 'production' && process.env.UNICA_RUNTIME !== 'production') {
  throw new Error('Refusing to create an admin account when NODE_ENV is production outside UNICA_RUNTIME=production')
}

const email = process.env.PAYLOAD_ADMIN_EMAIL
const password = process.env.PAYLOAD_ADMIN_PASSWORD
if (!email || !password || password === 'change-me' || password.length < 12) {
  throw new Error('PAYLOAD_ADMIN_EMAIL et un mot de passe d’au moins 12 caractères sont requis')
}

const payload = await getPayload({ config })
const existing = await payload.find({
  collection: 'users',
  where: { email: { equals: email } },
  limit: 1,
  overrideAccess: true,
})

if (existing.totalDocs === 0) {
  await payload.create({
    collection: 'users',
    overrideAccess: true,
    data: { email, password, role: 'admin' },
  })
  console.log(`Admin created: ${email}`)
} else {
  console.log(`Admin already present: ${email}`)
}

await payload.destroy()
process.exit(0)
