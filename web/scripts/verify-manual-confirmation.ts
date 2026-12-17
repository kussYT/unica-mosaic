/**
 * Parcours isolé : la même création que le formulaire magasin, Resend simulé.
 * Aucune écriture en base. Les destinataires simulés sont seulement l’adresse de test.
 */
import { assertCanOccupy } from '../src/lib/availability.ts'
import { arrivalNoticeForWorkshop, defaultArrivalNotice } from '../src/lib/arrival.ts'
import { sendBookingEmails } from '../src/lib/mail.ts'
import { formatReservationWhen } from '../src/lib/stripe-fulfillment.ts'
import { notifyManualConfirmation } from '../src/lib/manual-confirmation.ts'
import { completeReservationEmail, createStoreReservation } from '../src/lib/store.ts'
import { resendReservationEmails } from '../src/lib/stripe-fulfillment.ts'
import { storeBusinessError } from '../src/lib/store-action-message.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const TEST_TO = 'mariusfranck20@gmail.com'
process.env.RESEND_API_KEY = 're_test_mock'
process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
process.env.BOOKING_NOTIFY_EMAIL = TEST_TO

const originalFetch = globalThis.fetch
const calls: { to: string; subject: string; html: string; text: string }[] = []
let refuseResend = false
globalThis.fetch = async (input, init) => {
  const url = String(input)
  if (!url.includes('api.resend.com')) return originalFetch(input, init)
  const body = JSON.parse(String(init?.body)) as { to?: string[]; subject?: string; html?: string; text?: string }
  const to = Array.isArray(body.to) ? String(body.to[0]) : ''
  calls.push({ to, subject: body.subject || '', html: body.html || '', text: body.text || '' })
  if (refuseResend || to !== TEST_TO) {
    return new Response(JSON.stringify({ message: 'refus simulé' }), { status: 403 })
  }
  return new Response(JSON.stringify({ id: 'sim-local' }), { status: 200 })
}

const session = {
  id: 5,
  startsAt: '2026-12-20T13:00:00.000Z',
  endsAt: '2026-12-20T16:00:00.000Z',
  place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
  _status: 'published',
  state: 'scheduled',
  workshop: {
    title: 'Atelier test',
    _status: 'published',
    priceCents: 7000,
    practicalInfo: null,
    tone: 'plum',
  },
}

type Doc = Record<string, unknown> & { id: number }
const docs = new Map<number, Doc>()
let seq = 100

const payload = {
  find: async () => ({ docs: [session] }),
  findGlobal: async () => {
    throw new Error('pas de global dans ce test')
  },
  findByID: async ({ collection, id }: { collection: string; id: number | string }) => {
    if (collection === 'sessions') return session
    const doc = docs.get(Number(id))
    if (!doc) return null
    return { ...doc, session }
  },
  create: async ({ collection, data }: { collection: string; data: Doc }) => {
    if (collection !== 'reservations') throw new Error(collection)
    const doc: Doc = {
      id: seq++,
      customerEmailSent: false,
      staffEmailSent: false,
      confirmationEmailSentAt: null,
      adminNote: null,
      ...data,
    }
    docs.set(doc.id, doc)
    await notifyManualConfirmation({
      doc: doc as never,
      previousDoc: null,
      operation: 'create',
      req: { payload: payload as never },
    })
    return docs.get(doc.id)
  },
  update: async ({
    id,
    data,
    context,
  }: {
    id: number | string
    data: Doc
    context?: Record<string, unknown>
  }) => {
    const previous = { ...docs.get(Number(id))! }
    const doc = { ...previous, ...data }
    docs.set(doc.id, doc)
    await notifyManualConfirmation({
      doc: doc as never,
      previousDoc: previous as never,
      operation: 'update',
      req: { payload: payload as never },
      context,
    })
    return docs.get(doc.id)
  },
}

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

const customerCalls = () => calls.filter((call) => call.subject.startsWith('UNICA — confirmation'))

try {
  const winter = formatReservationWhen('2026-12-20T13:00:00.000Z', '2026-12-20T16:00:00.000Z')
  const summer = formatReservationWhen('2026-06-01T08:00:00.000Z', '2026-06-01T10:00:00.000Z')
  check(/14:00|14 h 00/.test(winter) && /17:00|17 h 00/.test(winter), `Hiver Paris : ${winter}`)
  check(/10:00|10 h 00/.test(summer) && /12:00|12 h 00/.test(summer), `Été Paris : ${summer}`)
  check(!/AM|PM/i.test(winter + summer), 'Pas de AM/PM')
  check(!winter.includes('13:00') && !summer.startsWith('lundi 1 juin 2026, 08'), 'Pas l’heure UTC')

  const before = customerCalls().length
  await createStoreReservation(
    payload as never,
    { id: 1 } as never,
    form({
      session: '5',
      participants: '1',
      firstName: 'Pauline',
      lastName: 'Test',
      email: TEST_TO,
      paid: '30',
      gift: '20',
      total: '70',
    }),
  )
  check(customerCalls().length === before + 1, 'Création confirmée : un e-mail client')
  const createdId = [...docs.keys()].at(-1)!
  const sent = customerCalls().at(-1)!
  check(sent.to === TEST_TO, 'Le client simulé est l’adresse de test')
  check(sent.html.includes('Bonjour Pauline,'), 'Le bonjour reprend le prénom')
  check((sent.html.match(/Le règlement s’effectue directement à l’atelier\./g) || []).length === 1, 'La phrase de règlement une seule fois')
  check(sent.html.includes('Bon cadeau') && sent.html.includes('Déjà payé'), 'Bon cadeau et déjà payé visibles')
  check(sent.html.includes('20,00') && sent.text.includes('20,00'), 'Le bon cadeau de 20 € et le reste à payer sont les mêmes montants')
  check(docs.get(createdId)?.giftCents === 2000 && docs.get(createdId)?.balanceCents === 2000, '30 € payés et 20 € de bon sur 70 € laissent 20 €')
  check(sent.html.includes('Reste à payer') && sent.html.includes('font-size:22px'), 'Le reste à payer est mis en avant')
  check(sent.html.includes('Marie') && sent.html.includes('À très bientôt'), 'Signature de Marie')
  check(/14:00|14 h 00/.test(sent.html), `Horaire du mail en heure de Paris : ${sent.text}`)
  check(sent.html.includes('Arrivée') && sent.html.includes('13:45'), 'Arrivée 15 minutes avant, heure de Paris')
  check(sent.html.includes('On arrive 15 minutes avant, les artistes !'), 'Le texte d’arrivée est dans la confirmation')
  check(!sent.html.includes('0,00 €'), 'Pas de montant à zéro')

  const afterFirst = calls.length
  await payload.update({ id: createdId, data: { phone: '0600000000' } })
  check(calls.length === afterFirst, 'Seconde sauvegarde : pas de second envoi')

  const quiet = calls.length
  await createStoreReservation(
    payload as never,
    { id: 1 } as never,
    form({
      session: '5',
      participants: '1',
      firstName: 'Camille',
      email: '',
      total: '70',
    }),
  )
  check(calls.length === quiet, 'Sans e-mail : aucun envoi')
  const missingId = [...docs.keys()].at(-1)!
  check(docs.get(missingId)?.customerEmailSent !== true, 'La confirmation reste non envoyée')

  await completeReservationEmail(
    payload as never,
    { id: 1 } as never,
    form({ reservation: String(missingId), email: TEST_TO }),
  )
  check(customerCalls().length === before + 2, 'Ajout de l’e-mail : un envoi')
  const added = customerCalls().at(-1)!
  check(added.html.includes('Bonjour Camille,'), 'Le second envoi salue Camille')
  check(!added.html.includes('Déjà payé') && !added.html.includes('Bon cadeau'), 'Les lignes à zéro restent absentes')
  check((added.html.match(/Le règlement s’effectue directement à l’atelier\./g) || []).length === 1, 'Règlement encore une seule fois')

  const afterAdd = calls.length
  await payload.update({ id: missingId, data: { phone: '0600000001' } })
  check(calls.length === afterAdd, 'Sauvegarde après l’ajout : pas de doublon')

  const paid = {
    id: 7,
    status: 'confirmed',
    origin: 'online',
    paymentStatus: 'paid',
    email: TEST_TO,
    firstName: 'Léa',
    lastName: 'Martin',
    participants: 1,
    paidCents: 7000,
    balanceCents: 0,
    totalCents: 7000,
    giftCents: 0,
    customerEmailSent: false,
    staffEmailSent: false,
    confirmationEmailSentAt: null,
    adminNote: null,
    session,
  }
  docs.set(7, paid)
  const stripeCalls = customerCalls().length
  await notifyManualConfirmation({
    doc: paid as never,
    operation: 'update',
    req: { payload: payload as never },
  })
  check(customerCalls().length === stripeCalls, 'Une réservation en ligne n’est pas envoyée par le hook manuel')
  const firstStripe = await resendReservationEmails(payload as never, 7)
  const secondStripe = await resendReservationEmails(payload as never, 7)
  check(firstStripe.body.customerSent === true, 'Le paiement Stripe envoie une fois')
  check(customerCalls().length === stripeCalls + 1, 'Un seul e-mail client pour le paiement')
  const stripeMail = customerCalls().at(-1)!
  check(stripeMail.html.includes('Bonjour Léa,'), 'Le paiement Stripe garde le prénom')
  check(stripeMail.html.includes('13:45') && stripeMail.html.includes('On arrive 15 minutes avant'), 'La confirmation en ligne indique l’arrivée')
  check(!/Le règlement s’effectue directement à l’atelier/.test(stripeMail.html), 'Le paiement en ligne ne parle pas du règlement à l’atelier')
  check(secondStripe.body.message.includes('déjà été envoyés'), 'Le second passage Stripe ne renvoie pas')
  check(calls.every((call) => call.to === TEST_TO), 'Aucun autre destinataire')

  const logs: string[] = []
  const previousInfo = console.info
  console.info = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '))
  }
  const logged = await createStoreReservation(
    payload as never,
    { id: 1 } as never,
    form({
      session: '5',
      participants: '1',
      firstName: 'Inès',
      email: TEST_TO,
      paid: '70',
      total: '70',
    }),
  )
  console.info = previousInfo
  check(logged.includes('Rien à encaisser'), 'Paiement intégral magasin : rien à encaisser')
  const fullMail = customerCalls().at(-1)!
  check(fullMail.html.includes('Votre paiement est confirmé.'), 'Paiement intégral : paiement confirmé')
  check(!fullMail.html.includes('Le règlement s’effectue directement à l’atelier.'), 'Paiement intégral : pas de règlement à l’atelier')
  check(!fullMail.html.includes('Reste à payer'), 'Paiement intégral : pas de reste à payer')
  check(fullMail.html.includes('70,00'), 'Paiement intégral : le total est dans le courrier')
  check(
    logs.some((line) => line.includes('acceptée par Resend') && line.includes('livraison n’est pas confirmée')),
    'Un HTTP 200 est journalisé comme accepté, pas livré',
  )

  const partial = await sendBookingEmails({
    toCustomer: TEST_TO,
    firstName: 'Nora',
    lastName: 'Test',
    workshopTitle: 'Atelier test',
    whenLabel: 'dimanche 20 décembre 2026, 14:00–17:00',
    participants: 1,
    paidCents: 3000,
    balanceCents: 4000,
    totalCents: 7000,
    confirmationTone: 'workshop',
    paymentStatus: 'partial',
    startsAt: '2026-12-20T13:00:00.000Z',
    place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
  }, { customer: true, staff: false })
  check(partial.customer.sent === true && partial.staff.skipped === true, 'Partiel : un seul courrier client simulé')
  const partialMail = customerCalls().at(-1)!
  check(partialMail.html.includes('Le règlement s’effectue directement à l’atelier.'), 'Partiel : règlement à l’atelier')
  check(partialMail.html.includes('Déjà payé') && partialMail.html.includes('30,00'), 'Partiel : déjà payé 30 €')
  check(partialMail.html.includes('Reste à payer') && partialMail.html.includes('40,00'), 'Partiel : reste 40 €')

  const onSite = await sendBookingEmails({
    toCustomer: TEST_TO,
    firstName: 'Nora',
    lastName: 'Test',
    workshopTitle: 'Atelier test',
    whenLabel: 'dimanche 20 décembre 2026, 14:00–17:00',
    participants: 1,
    paidCents: 0,
    balanceCents: 7000,
    totalCents: 7000,
    confirmationTone: 'workshop',
    paymentStatus: 'unpaid',
    startsAt: '2026-12-20T13:00:00.000Z',
    place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
  }, { customer: true, staff: false })
  check(onSite.customer.sent === true, 'Règlement à l’atelier : courrier simulé')
  const onSiteMail = customerCalls().at(-1)!
  check((onSiteMail.html.match(/Le règlement s’effectue directement à l’atelier\./g) || []).length === 1, 'Règlement à l’atelier une seule fois')
  check(!onSiteMail.html.includes('Déjà payé'), 'Rien de payé : pas de ligne déjà payé')
  check(onSiteMail.html.includes('les artistes') && !onSiteMail.html.includes('les meufs'), 'Sans Recolle-toi meuf : les artistes')

  const meufs = await sendBookingEmails({
    toCustomer: TEST_TO,
    firstName: 'Nora',
    lastName: 'Test',
    workshopTitle: 'Recolle-toi meuf',
    whenLabel: 'dimanche 20 décembre 2026, 14:00–17:00',
    participants: 1,
    paidCents: 7000,
    balanceCents: 0,
    totalCents: 7000,
    confirmationTone: 'reserved',
    paymentStatus: 'paid',
    startsAt: '2026-12-20T13:00:00.000Z',
    place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
  }, { customer: true, staff: false })
  check(meufs.customer.sent === true, 'Titre Recolle-toi meuf : courrier simulé')
  const meufsMail = customerCalls().at(-1)!
  check(meufsMail.html.includes('les meufs') && !meufsMail.html.includes('les artistes'), 'Titre Recolle-toi meuf : les meufs')
  check(
    arrivalNoticeForWorkshop(defaultArrivalNotice, 'Recolle-toi meuf — soirée') === defaultArrivalNotice.replaceAll('les artistes', 'les meufs'),
    'La fonction ne remplace que les artistes pour ce titre',
  )
  check(
    arrivalNoticeForWorkshop(defaultArrivalNotice, 'Pixel Kids') === defaultArrivalNotice.trim(),
    'Un autre titre garde les artistes',
  )

  const beforeRefuse = calls.length
  refuseResend = true
  const refusedIdStart = seq
  await createStoreReservation(
    payload as never,
    { id: 1 } as never,
    form({
      session: '5',
      participants: '1',
      firstName: 'Sam',
      email: TEST_TO,
      total: '70',
    }),
  )
  refuseResend = false
  const refused = docs.get(refusedIdStart)
  check(calls.length > beforeRefuse, 'Refus Resend : l’appel a bien été tenté')
  check(refused?.customerEmailSent !== true, 'Refus Resend : la confirmation n’est pas marquée envoyée')

  const trigger = new Error('insert or update failed')
  trigger.cause = new Error('ERROR: Cette session est complète.')
  check(storeBusinessError(trigger) === 'Cette session est complète.', 'Marie voit exactement « Cette session est complète. »')
  check(storeBusinessError(new Error('écriture impossible')) === undefined, 'Une autre erreur ne devient pas cette raison')

  const seatPayload = {
    findByID: async ({ id }: { id: number }) => ({
      id,
      state: id === 1 ? 'full' : 'scheduled',
      manualFull: id === 3,
      capacity: 8,
    }),
    find: async () => ({ docs: [] }),
  }
  let fullBlocked = false
  try {
    await assertCanOccupy(seatPayload as never, 1, 1)
  } catch (error) {
    fullBlocked = error instanceof Error && error.message === 'Cette session est complète.'
  }
  let manualBlocked = false
  try {
    await assertCanOccupy(seatPayload as never, 3, 1)
  } catch (error) {
    manualBlocked = error instanceof Error && error.message === 'Cette session est complète.'
  }
  let ownHoldKept = false
  try {
    await assertCanOccupy(seatPayload as never, 1, 1, 9, { keepOwnHold: true })
    ownHoldKept = true
  } catch {
    ownHoldKept = false
  }
  check(fullBlocked, 'Séance pleine : pas de nouvelle inscription')
  check(manualBlocked, 'Fermeture à la main : pas de nouvelle inscription')
  check(ownHoldKept, 'keepOwnHold laisse confirmer une retenue déjà en place')
} catch (error) {
  failures.push(error instanceof Error ? error.stack || error.message : String(error))
} finally {
  globalThis.fetch = originalFetch
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Confirmation manuelle : un envoi, pas de doublon, e-mail ajouté ensuite, Stripe inchangé. Resend simulé.')
