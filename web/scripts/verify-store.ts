import assert from 'node:assert/strict'
import path from 'node:path'
import { getPayload } from 'payload'

import config from '../src/payload.config.ts'
import { getRemainingSeats } from '../src/lib/availability.ts'
import { adjustProductStock, getProductStocks } from '../src/lib/product-inventory.ts'
import { createStoreReservation, createStoreSession, parisWorkshopTime, readStockAdjustment } from '../src/lib/store.ts'

const target = new URL(process.env.DATABASE_URL ?? '')
assert(['localhost', '127.0.0.1'].includes(target.hostname) && target.port === '5433' &&
  target.pathname === '/unica_mosaic_local', 'Vérification réservée à la base UNICA locale.')

const stamp = Date.now()
const payload = await getPayload({ config })
const cleanup: (() => Promise<unknown>)[] = []
const form = (input: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(input)) data.set(key, value)
  return data
}

try {
  assert.equal(parisWorkshopTime('2099-01-14', '14:30'), '2099-01-14T13:30:00.000Z')
  assert.equal(parisWorkshopTime('2099-07-14', '14:30'), '2099-07-14T12:30:00.000Z')
  assert.throws(() => parisWorkshopTime('2030-03-31', '02:30'), /invalide ou ambiguë/)
  assert.throws(() => parisWorkshopTime('2030-10-27', '02:30'), /invalide ou ambiguë/)
  assert.throws(() => parisWorkshopTime('2099-02-30', '10:00'), /invalide/)
  assert.throws(() => readStockAdjustment(form({ product: '1', quantity: '0', direction: 'remove' })))

  const editor = await payload.create({ collection: 'users', data: {
    email: `controle-magasin-${stamp}@unica.local`, password: crypto.randomUUID(), role: 'editor',
  } })
  const user = { ...editor, collection: 'users' as const }
  cleanup.unshift(() => payload.delete({ collection: 'users', id: editor.id }))
  const workshop = await payload.create({ collection: 'workshops', data: {
    title: 'Contrôle magasin', slug: `controle-magasin-${stamp}`, summary: 'Contrôle', description: 'Contrôle',
    priceCents: 4500, depositCents: 2000, _status: 'published',
  } })
  cleanup.unshift(() => payload.delete({ collection: 'workshops', id: workshop.id }))
  cleanup.unshift(async () => {
    const { docs } = await payload.find({ collection: 'sessions', depth: 0, pagination: false,
      where: { workshop: { equals: workshop.id } } })
    for (const { id } of docs) {
      await payload.delete({ collection: 'reservations', where: { session: { equals: id } } })
      await payload.delete({ collection: 'sessions', id })
    }
  })

  await createStoreSession(payload, user, form({ workshop: String(workshop.id), day: '2099-08-14',
    start: '14:00', end: '15:30', capacity: '1' }))
  const { docs: [session] } = await payload.find({ collection: 'sessions', depth: 0, overrideAccess: false,
    where: { workshop: { equals: workshop.id } } })
  assert.equal(session?.startsAt, '2099-08-14T12:00:00.000Z')
  const reserve = (name: string) => createStoreReservation(payload, user, form({
    session: String(session.id), firstName: 'Contrôle', lastName: name,
    email: `${name}@unica.local`, participants: '1',
  }))
  const reservations = await Promise.allSettled([reserve('Premier'), reserve('Deuxième')])
  assert.equal(reservations.filter(({ status }) => status === 'fulfilled').length, 1)
  assert.equal(await getRemainingSeats(payload, session.id), 0)
  const { docs: [reservation] } = await payload.find({ collection: 'reservations', depth: 0,
    where: { session: { equals: session.id } } })
  assert.equal(reservation.balanceCents, 4500)
  assert.equal(reservation.paymentStatus, 'unpaid')
  assert.equal(reservation.origin, 'manual')

  const photo = await payload.create({ collection: 'media', data: { alt: 'Contrôle magasin' },
    filePath: path.resolve('public/images/pictogramme-unica.png') })
  cleanup.unshift(() => payload.delete({ collection: 'media', id: photo.id }))
  const product = await payload.create({ collection: 'products', data: {
    title: 'Kit de contrôle', slug: `kit-controle-${stamp}`, description: 'Contrôle', contents: 'Contrôle',
    photos: [photo.id], priceCents: 100, stock: 1, _status: 'published',
  } })
  cleanup.unshift(() => payload.delete({ collection: 'products', id: product.id }))
  await payload.update({ collection: 'products', id: product.id, draft: true, data: { title: 'Brouillon de contrôle' } })

  const withdrawals = await Promise.allSettled([
    adjustProductStock(payload, product.id, -1),
    adjustProductStock(payload, product.id, -1),
  ])
  assert.equal(withdrawals.filter(({ status }) => status === 'fulfilled').length, 1)
  assert.equal((await getProductStocks(payload, [product.id])).get(product.id), 0)
  await Promise.all([adjustProductStock(payload, product.id, 2), adjustProductStock(payload, product.id, 3)])
  assert.equal((await getProductStocks(payload, [product.id])).get(product.id), 5)
  assert.equal((await payload.findByID({ collection: 'products', id: product.id })).title, 'Kit de contrôle')
  assert.equal((await payload.findByID({ collection: 'products', id: product.id, draft: true })).title, 'Brouillon de contrôle')

  await assert.rejects(() => payload.updateGlobal({ slug: 'page-accueil', overrideAccess: false, data: {} }))
  assert.ok((await payload.findGlobal({ slug: 'page-accueil', overrideAccess: false })).heroTitle)
  console.log('Mode magasin : dates, dernière place, stocks concurrents, brouillons et accès vérifiés.')
} finally {
  try {
    for (const remove of cleanup) await remove()
  } finally {
    await payload.destroy()
  }
}
