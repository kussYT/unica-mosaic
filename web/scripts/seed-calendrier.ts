import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { databaseTargetError } from '../src/lib/database-target.ts'

const databaseUrl = process.env.DATABASE_URL || ''
const databaseFailure = databaseTargetError(databaseUrl, process.env.UNICA_RUNTIME, process.env.NODE_ENV)
if (databaseFailure) throw new Error(databaseFailure)

const note = 'Repris du calendrier papier. Le titre est à confirmer : le modifier ici change toutes les dates de cet atelier.'
const place = 'Heure non lue sur le calendrier papier'

const groups: { slug: string; title: string; dates: string[] }[] = [
  { slug: 'papier-mata', title: 'MATA', dates: ['2026-12-02', '2026-12-09'] },
  { slug: 'papier-marche-noel', title: 'Marché de Noël', dates: ['2026-12-07', '2026-12-19'] },
  { slug: 'papier-plein', title: 'Plein…', dates: ['2026-12-10'] },
  { slug: 'papier-mosaique', title: 'Mosaïque', dates: ['2026-12-11', '2026-12-16'] },
  { slug: 'papier-menu', title: 'Menu e…', dates: ['2026-12-12'] },
  { slug: 'papier-atelier', title: 'Atelier', dates: ['2026-12-15', '2026-12-17', '2026-12-20', '2026-12-22', '2027-01-29'] },
  { slug: 'papier-atelier-enfant', title: 'Atelier enfant', dates: ['2026-12-21', '2026-12-30', '2027-01-20', '2027-01-23'] },
  { slug: 'papier-atelier-cafe', title: 'Atelier café', dates: ['2026-12-27'] },
]

const payload = await getPayload({ config })

for (const group of groups) {
  const existing = await payload.find({
    collection: 'workshops',
    where: { slug: { equals: group.slug } },
    limit: 1,
    overrideAccess: true,
    draft: true,
  })
  const workshop = existing.docs[0] ?? await payload.create({
    collection: 'workshops',
    overrideAccess: true,
    draft: false,
    data: {
      title: group.title,
      slug: group.slug,
      label: 'CALENDRIER PAPIER',
      summary: note,
      description: note,
      tone: 'pink',
      _status: 'published',
    },
  })
  const already = await payload.find({
    collection: 'sessions',
    where: { workshop: { equals: workshop.id } },
    limit: 1,
    overrideAccess: true,
    draft: true,
  })
  if (already.totalDocs > 0) {
    console.log(`déjà présent : ${group.title}`)
    continue
  }
  for (const day of group.dates) {
    await payload.create({
      collection: 'sessions',
      overrideAccess: true,
      draft: false,
      data: {
        workshop: workshop.id,
        startsAt: `${day}T10:00:00+01:00`,
        endsAt: `${day}T11:00:00+01:00`,
        place,
        state: 'scheduled',
        _status: 'published',
      },
    })
  }
  console.log(`${group.title} : ${group.dates.length} date(s)`)
}

await payload.destroy()
process.exit(0)
