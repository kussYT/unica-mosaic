import { ALREADY_SENT_MESSAGE, combineRecipient, confirmationStamp } from '../src/lib/email-delivery.ts'
import { sendBookingEmails } from '../src/lib/mail.ts'
import { sendKitOrderEmails } from '../src/lib/order-mail.ts'
import { orderResendEndpoint, reservationResendEndpoint, resendKitOrderEmails } from '../src/lib/resend-email.ts'
import { resendReservationEmails } from '../src/lib/stripe-fulfillment.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const savedEnv = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  BOOKING_FROM_EMAIL: process.env.BOOKING_FROM_EMAIL,
  CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL,
  BOOKING_NOTIFY_EMAIL: process.env.BOOKING_NOTIFY_EMAIL,
}

const restoreEnv = () => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

const clearMailEnv = () => {
  delete process.env.RESEND_API_KEY
  delete process.env.BOOKING_FROM_EMAIL
  delete process.env.CONTACT_FROM_EMAIL
  delete process.env.BOOKING_NOTIFY_EMAIL
}

const setMailEnv = () => {
  process.env.RESEND_API_KEY = 're_test_mock'
  process.env.BOOKING_FROM_EMAIL = 'atelier@example.com'
  delete process.env.CONTACT_FROM_EMAIL
  process.env.BOOKING_NOTIFY_EMAIL = 'marie@example.com'
}

type SentCall = { to: string; subject: string; text: string }

const originalFetch = globalThis.fetch
const calls: SentCall[] = []
let deliver: (to: string) => Response = () => new Response('no', { status: 502 })

globalThis.fetch = async (input, init) => {
  const url = String(input)
  if (!url.includes('api.resend.com')) return originalFetch(input, init)
  const body = JSON.parse(String(init?.body)) as { to?: string[]; subject?: string; text?: string }
  const to = Array.isArray(body.to) ? String(body.to[0]) : ''
  calls.push({ to, subject: body.subject || '', text: body.text || '' })
  return deliver(to)
}

const claimsSent = (message: string) =>
  message.includes('E-mail client envoyé.') ||
  message.includes('Notification Marie envoyée.') ||
  message.includes('E-mail atelier envoyé.') ||
  message.includes(ALREADY_SENT_MESSAGE)

const reservationDoc = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  status: 'confirmed',
  paymentStatus: 'paid',
  email: 'client@example.com',
  firstName: 'Léa',
  lastName: 'Martin',
  participants: 1,
  paidCents: 2500,
  balanceCents: 0,
  customerEmailSent: false,
  staffEmailSent: false,
  confirmationEmailSentAt: null as string | null,
  adminNote: null as string | null,
  session: {
    startsAt: '2026-06-01T08:00:00.000Z',
    endsAt: '2026-06-01T10:00:00.000Z',
    place: null,
    workshop: { title: 'Atelier test', practicalInfo: null },
  },
  ...extra,
})

const reservationPayload = (doc: ReturnType<typeof reservationDoc>) => {
  const stored = { ...doc }
  return {
    payload: {
      findByID: async () => structuredClone(stored),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(stored, data)
        return structuredClone(stored)
      },
    },
    read: () => stored,
  }
}

type KitStore = {
  id: number
  paymentStatus: 'pending' | 'paid' | 'failed' | 'exception'
  customerEmailSent: boolean
  staffEmailSent: boolean
  emailsStartedAt: string | null
  adminNote: string | null
}

const kitPayload = (store: KitStore) => ({
  db: {
    pool: {
      query: async (sql: string, params: unknown[] = []) => {
        if (sql.includes('RETURNING customer_email_sent')) {
          const started = store.emailsStartedAt ? new Date(store.emailsStartedAt).getTime() : null
          const lockFresh = started !== null && Date.now() - started < 20_000
          const needs = store.paymentStatus === 'paid' && (!store.customerEmailSent || !store.staffEmailSent)
          if (!needs || lockFresh) return { rows: [], rowCount: 0 }
          store.emailsStartedAt = new Date().toISOString()
          return {
            rows: [{ customer_email_sent: store.customerEmailSent, staff_email_sent: store.staffEmailSent }],
            rowCount: 1,
          }
        }
        if (sql.startsWith('SELECT admin_note')) return { rows: [{ admin_note: store.adminNote }], rowCount: 1 }
        if (sql.includes('admin_note = $2')) {
          store.adminNote = (params[1] as string | null) || null
          return { rows: [], rowCount: 1 }
        }
        if (sql.includes('customer_email_sent = $2')) {
          store.customerEmailSent = Boolean(params[1])
          store.staffEmailSent = Boolean(params[2])
          store.emailsStartedAt = params[3] ? store.emailsStartedAt || new Date().toISOString() : null
          return { rows: [], rowCount: 1 }
        }
        throw new Error(`SQL inattendue : ${sql}`)
      },
    },
  },
  findByID: async () => ({
    id: store.id,
    firstName: 'Léa',
    lastName: 'Martin',
    email: 'client@example.com',
    phone: '0600000000',
    quantity: 1,
    amountCents: 2500,
    paymentStatus: store.paymentStatus,
    exceptionReason: null,
    customerEmailSent: store.customerEmailSent,
    staffEmailSent: store.staffEmailSent,
    emailsStartedAt: store.emailsStartedAt,
    product: { title: 'Kit test', slug: 'kit-test' },
  }),
})

const asRequest = (user: unknown, payload: unknown, id: string, collection: 'reservations' | 'orders') =>
  ({
    user,
    payload,
    routeParams: { id },
    url: `http://127.0.0.1/api/${collection}/renvoi-email/${id}`,
  }) as never

try {
  check(combineRecipient(true, { sent: false, reason: 'échec' }) === true, 'Un envoi déjà accepté reste accepté')
  check(combineRecipient(false, { sent: false, skipped: true }) === false, 'Un saut n’est pas un succès')
  check(confirmationStamp(false, 'ancienne', 'maintenant') === null, 'Un échec efface la date d’envoi')
  check(confirmationStamp(true, null, 'maintenant') === 'maintenant', 'Les deux succès posent la date')

  clearMailEnv()
  const beforeConfig = calls.length
  const missing = await sendBookingEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    workshopTitle: 'Atelier test',
    whenLabel: 'Date à confirmer',
    participants: 1,
    paidCents: 2500,
    balanceCents: 0,
  })
  const missingKit = await sendKitOrderEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    kitTitle: 'Kit test',
    quantity: 1,
    paidCents: 2500,
  })
  check(missing.customer.sent === false && missing.staff.sent === false, 'Réservation : configuration absente, sent faux')
  check(missingKit.customer.sent === false && missingKit.staff.sent === false, 'Kit : configuration absente, sent faux')
  check(calls.length === beforeConfig, 'Sans configuration, Resend n’est pas appelé')

  setMailEnv()
  delete process.env.RESEND_API_KEY
  const noKey = await sendBookingEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    workshopTitle: 'Atelier test',
    whenLabel: 'Date à confirmer',
    participants: 1,
    paidCents: 2500,
    balanceCents: 0,
  })
  check(noKey.customer.sent === false && noKey.staff.reason?.includes('RESEND_API_KEY') === true, 'Sans clé, aucun succès')

  setMailEnv()
  delete process.env.BOOKING_FROM_EMAIL
  delete process.env.CONTACT_FROM_EMAIL
  const noFrom = await sendBookingEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    workshopTitle: 'Atelier test',
    whenLabel: 'Date à confirmer',
    participants: 1,
    paidCents: 2500,
    balanceCents: 0,
  })
  check(noFrom.customer.sent === false && noFrom.staff.sent === false, 'Sans expéditeur, aucun succès')
  check(calls.length === beforeConfig, 'Une configuration sans clé ni expéditeur n’appelle pas Resend')

  setMailEnv()
  delete process.env.BOOKING_NOTIFY_EMAIL
  const noNotify = await sendBookingEmails({
    toCustomer: 'client@example.com',
    firstName: 'Léa',
    lastName: 'Martin',
    workshopTitle: 'Atelier test',
    whenLabel: 'Date à confirmer',
    participants: 1,
    paidCents: 2500,
    balanceCents: 0,
  })
  check(
    noNotify.customer.sent === false && noNotify.staff.reason?.includes('BOOKING_NOTIFY_EMAIL') === true,
    'Sans BOOKING_NOTIFY_EMAIL, Marie n’est pas notifiée et le client n’est pas marqué envoyé',
  )
  check(calls.length === beforeConfig + 3, 'Sans notification Marie, seul le client est tenté, avec trois essais')

  setMailEnv()
  const beforeSkipped = calls.length
  const skipped = await sendBookingEmails(
    {
      toCustomer: 'client@example.com',
      firstName: 'Léa',
      lastName: 'Martin',
      workshopTitle: 'Atelier test',
      whenLabel: 'Date à confirmer',
      participants: 1,
      paidCents: 2500,
      balanceCents: 0,
    },
    { customer: false, staff: false },
  )
  check(skipped.customer.skipped === true && skipped.customer.sent === false, 'Aucun destinataire : pas d’envoi')
  check(calls.length === beforeSkipped, 'Les deux destinataires déjà servis : Resend n’est pas rappelé')

  const held = reservationPayload(reservationDoc({ status: 'held' }))
  const heldResult = await resendReservationEmails(held.payload as never, 7)
  check(heldResult.status === 409 && heldResult.body.customerSent === false, 'Une réservation non confirmée n’est pas envoyée')
  check(heldResult.body.message.includes('Aucun e-mail n’est parti'), 'Le refus ne dit pas que l’e-mail est parti')

  clearMailEnv()
  const unconfigured = reservationPayload(reservationDoc())
  const unconfiguredResult = await resendReservationEmails(unconfigured.payload as never, 7)
  check(unconfiguredResult.body.customerSent === false && unconfiguredResult.body.staffSent === false, 'Renvoi sans configuration : sent faux')
  check(unconfigured.read().confirmationEmailSentAt === null, 'Sans succès, confirmationEmailSentAt reste vide')
  check(!claimsSent(unconfiguredResult.body.message), 'Le message ne revendique pas un envoi')
  check(String(unconfigured.read().adminNote).includes('E-mail client non envoyé'), 'La note client reste honnête')
  check(String(unconfigured.read().adminNote).includes('Notification Marie non envoyée'), 'La note Marie reste honnête')

  setMailEnv()
  deliver = () => new Response('no', { status: 502 })
  const failedStore = reservationPayload(reservationDoc())
  const failedCalls = calls.length
  const failed = await resendReservationEmails(failedStore.payload as never, 7)
  check(calls.length === failedCalls + 6, 'Un refus temporaire retente chaque destinataire trois fois')
  check(failed.body.customerSent === false && failed.body.staffSent === false, 'Refus Resend : sent faux')
  check(failedStore.read().confirmationEmailSentAt === null, 'Refus Resend : pas de date d’envoi')
  check(failedStore.read().customerEmailSent === false && failedStore.read().staffEmailSent === false, 'Refus Resend : indicateurs faux')
  check(!claimsSent(failed.body.message), 'Refus Resend : le message ne dit pas que c’est parti')
  check(calls[failedCalls]?.subject === 'UNICA — confirmation de votre réservation', 'Le sujet client est inchangé')
  check(calls[failedCalls + 3]?.subject === 'UNICA — réservation d’atelier payée', 'Le sujet Marie est inchangé')
  check(calls[failedCalls]?.text.includes('Votre paiement est confirmé.'), 'Le texte de confirmation est inchangé')
  check(calls[failedCalls]?.text.includes('Référence : 7'), 'La confirmation cite la référence')
  check(calls[failedCalls]?.text.includes('Montant total'), 'La confirmation cite le montant total')
  check(calls[failedCalls + 3]?.text.includes('Back-office :'), 'La notification cite le back-office')

  deliver = (to) => (to === 'marie@example.com' ? new Response('no', { status: 502 }) : new Response('{}', { status: 200 }))
  const partialStore = reservationPayload(reservationDoc())
  const partialCalls = calls.length
  const partial = await resendReservationEmails(partialStore.payload as never, 7)
  check(partial.body.customerSent === true && partial.body.staffSent === false, 'Seul l’échec reste faux')
  check(partialStore.read().confirmationEmailSentAt === null, 'Un seul succès ne date pas l’ensemble')
  check(partial.body.message.includes('E-mail client envoyé.'), 'La cliente est indiquée seulement si sent est vrai')
  check(partial.body.message.includes('Notification Marie non envoyée'), 'L’échec de Marie reste explicite')
  check(!partial.body.message.includes('Notification Marie envoyée.'), 'Marie n’est pas marquée envoyée')

  deliver = () => new Response('{}', { status: 200 })
  const retryCalls = calls.length
  const retried = await resendReservationEmails(partialStore.payload as never, 7)
  check(calls.length === retryCalls + 1, 'Le renvoi ne rappelle que le destinataire manquant')
  check(calls[retryCalls]?.to === 'marie@example.com', 'Le second essai part vers Marie')
  check(retried.body.customerSent && retried.body.staffSent, 'Le second essai complète les deux')
  check(typeof partialStore.read().confirmationEmailSentAt === 'string', 'La date n’est écrite qu’après les deux succès')
  check(retried.body.message.includes('Notification Marie envoyée.'), 'Marie est indiquée après succès')
  check(!retried.body.message.includes('E-mail client envoyé.'), 'La cliente déjà servie n’est pas renvoyée dans le message')
  check(partialCalls + 4 === retryCalls, 'Le client part une fois, Marie est retentée trois fois')

  const again = calls.length
  const duplicate = await resendReservationEmails(partialStore.payload as never, 7)
  check(calls.length === again, 'Deux succès : aucun nouvel appel Resend')
  check(duplicate.body.message === ALREADY_SENT_MESSAGE, 'Deux succès : aucun nouveau message annoncé')

  deliver = () => new Response('{}', { status: 200 })
  const legacyFailed = reservationPayload(
    reservationDoc({
      confirmationEmailSentAt: '2026-01-01T00:00:00.000Z',
      adminNote: 'E-mail client non envoyé : Resend a refusé l’envoi (502).\nNotification Marie non envoyée : Resend a refusé l’envoi (502).',
    }),
  )
  const legacyCalls = calls.length
  const legacy = await resendReservationEmails(legacyFailed.payload as never, 7)
  check(calls.length === legacyCalls + 2, 'Une date posée à tort ne bloque pas le renvoi')
  check(legacy.body.customerSent && legacy.body.staffSent, 'Le renvoi après faux succès peut aboutir')
  check(legacyFailed.read().confirmationEmailSentAt !== '2026-01-01T00:00:00.000Z', 'La date est celle du vrai succès')

  const legacySent = reservationPayload(
    reservationDoc({
      confirmationEmailSentAt: '2026-01-02T00:00:00.000Z',
      adminNote: 'E-mail client envoyé.\nNotification Marie envoyée.',
    }),
  )
  const legacySentCalls = calls.length
  const legacyOk = await resendReservationEmails(legacySent.payload as never, 7)
  check(calls.length === legacySentCalls, 'Une note de succès déjà écrite n’est pas renvoyée')
  check(legacyOk.body.message === ALREADY_SENT_MESSAGE, 'Le message dit que les deux sont déjà partis')
  check(legacySent.read().customerEmailSent === true && legacySent.read().staffEmailSent === true, 'Les indicateurs rattrapent la note')

  const anonymous = await reservationResendEndpoint.handler(asRequest(null, reservationPayload(reservationDoc()).payload, '7', 'reservations'))
  const anonymousBody = (await anonymous.json()) as { message: string; customerSent: boolean }
  check(anonymous.status === 403 && anonymousBody.customerSent === false, 'Un visiteur ne peut pas renvoyer')
  check(anonymousBody.message.includes('personnel'), 'Le refus vise le personnel')

  const outsiderCalls = calls.length
  const outsider = await reservationResendEndpoint.handler(
    asRequest({ role: 'customer' }, reservationPayload(reservationDoc()).payload, '7', 'reservations'),
  )
  check(outsider.status === 403 && calls.length === outsiderCalls, 'Un rôle hors personnel ne déclenche pas Resend')

  const editorStore = reservationPayload(reservationDoc())
  const editor = await reservationResendEndpoint.handler(asRequest({ role: 'editor' }, editorStore.payload, '7', 'reservations'))
  const editorBody = (await editor.json()) as { customerSent: boolean; staffSent: boolean; message: string }
  check(editor.status === 200 && editorBody.customerSent && editorBody.staffSent, 'Un éditeur peut renvoyer une réservation')
  check(editorBody.message.includes('E-mail client envoyé.') && editorBody.message.includes('Notification Marie envoyée.'), 'Le succès éditeur cite les deux')

  clearMailEnv()
  const kit = {
    id: 4,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: null as string | null,
    adminNote: null as string | null,
  }
  const kitUnconfigured = await resendKitOrderEmails(kitPayload(kit) as never, 4)
  check(kitUnconfigured.body.customerSent === false && kit.emailsStartedAt === null, 'Kit sans configuration : pas de verrou')
  check(!claimsSent(kitUnconfigured.body.message), 'Kit sans configuration : pas de succès annoncé')
  check(String(kit.adminNote).includes('RESEND_API_KEY'), 'La note de kit cite la configuration manquante')

  const unpaid = { ...kit, adminNote: null, paymentStatus: 'pending' as const }
  const unpaidResult = await resendKitOrderEmails(kitPayload(unpaid) as never, 4)
  check(unpaidResult.status === 409 && unpaidResult.body.message.includes('Aucun e-mail n’est parti'), 'Une commande non payée n’est pas envoyée')

  setMailEnv()
  deliver = () => new Response('no', { status: 502 })
  const kitFailed = {
    id: 4,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: null as string | null,
    adminNote: null as string | null,
  }
  const kitFailedCalls = calls.length
  const kitFailedResult = await resendKitOrderEmails(kitPayload(kitFailed) as never, 4)
  check(calls.length === kitFailedCalls + 2, 'Le kit refusé tente les deux envois')
  check(kitFailedResult.body.customerSent === false && kitFailedResult.body.staffSent === false, 'Kit refusé : sent faux')
  check(kitFailed.emailsStartedAt === null, 'Un échec ne laisse pas emails_started_at')
  check(!claimsSent(kitFailedResult.body.message), 'Kit refusé : message honnête')
  check(String(kitFailed.adminNote).includes('E-mail client non envoyé'), 'Note client du kit')
  check(String(kitFailed.adminNote).includes('E-mail atelier non envoyé'), 'Note atelier du kit')

  deliver = () => new Response('{}', { status: 200 })
  const kitRetryCalls = calls.length
  const kitRetried = await resendKitOrderEmails(kitPayload(kitFailed) as never, 4)
  check(calls.length === kitRetryCalls + 2 && kitRetried.body.customerSent && kitRetried.body.staffSent, 'Après échec, le kit peut être renvoyé')
  check(typeof kitFailed.emailsStartedAt === 'string', 'emails_started_at n’est gardé que si les deux sont partis')
  check(calls[kitRetryCalls]?.subject === 'UNICA — votre commande de kit', 'Le sujet client du kit est inchangé')
  check(calls[kitRetryCalls + 1]?.subject === 'UNICA — commande de kit payée', 'Le sujet atelier du kit est inchangé')
  check(calls[kitRetryCalls]?.text.includes('Kit :'), 'Le courrier client du kit cite le kit')
  check(calls[kitRetryCalls]?.text.includes('Remise : à confirmer avec l’atelier.'), 'La remise du kit reste dans le courrier client')
  check(calls[kitRetryCalls + 1]?.text.includes('Commande Mosaic Kids'), 'La notification atelier garde le libellé de commande')
  check(!calls[kitRetryCalls]?.text.includes('Commande Mosaic Kids'), 'Le courrier client n’utilise pas le libellé interne')

  const kitDoneCalls = calls.length
  const kitDone = await resendKitOrderEmails(kitPayload(kitFailed) as never, 4)
  check(calls.length === kitDoneCalls && kitDone.body.message === ALREADY_SENT_MESSAGE, 'Kit déjà envoyé aux deux : pas de renvoi')

  deliver = (to) => (to === 'marie@example.com' ? new Response('no', { status: 502 }) : new Response('{}', { status: 200 }))
  const kitPartial = {
    id: 5,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: null as string | null,
    adminNote: null as string | null,
  }
  const kitPartialResult = await resendKitOrderEmails(kitPayload(kitPartial) as never, 5)
  check(kitPartial.customerEmailSent === true && kitPartial.staffEmailSent === false, 'Le kit retient seulement la cliente')
  check(kitPartial.emailsStartedAt === null, 'Un envoi partiel de kit ne verrouille pas le renvoi')
  check(kitPartialResult.body.message.includes('E-mail client envoyé.'), 'La cliente du kit est confirmée')
  check(kitPartialResult.body.message.includes('E-mail atelier non envoyé'), 'L’atelier du kit reste en échec')
  check(!kitPartialResult.body.message.includes('E-mail atelier envoyé.'), 'L’atelier n’est pas annoncé envoyé')

  deliver = () => new Response('{}', { status: 200 })
  const kitStaffCalls = calls.length
  const kitStaff = await resendKitOrderEmails(kitPayload(kitPartial) as never, 5)
  check(calls.length === kitStaffCalls + 1 && calls[kitStaffCalls]?.to === 'marie@example.com', 'Seul l’atelier manquant est renvoyé')
  check(kitStaff.body.staffSent && kitPartial.customerEmailSent && kitPartial.staffEmailSent, 'Le kit est complet après le destinataire manquant')
  check(!String(kitPartial.adminNote || '').includes('E-mail atelier non envoyé'), 'La note d’échec atelier est retirée après succès')

  const stuck = {
    id: 6,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: new Date().toISOString(),
    adminNote: null as string | null,
  }
  const stuckCalls = calls.length
  const stuckResult = await resendKitOrderEmails(kitPayload(stuck) as never, 6)
  check(calls.length === stuckCalls && stuckResult.body.customerSent === false, 'Un envoi déjà en cours n’est pas doublé')
  check(!claimsSent(stuckResult.body.message), 'L’envoi en cours n’est pas annoncé comme parti')

  const stale = {
    id: 8,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: new Date(Date.now() - 30_000).toISOString(),
    adminNote: null as string | null,
  }
  const staleCalls = calls.length
  const staleResult = await resendKitOrderEmails(kitPayload(stale) as never, 8)
  check(staleCalls + 2 === calls.length && staleResult.body.customerSent && staleResult.body.staffSent, 'Un verrou ancien n’empêche pas le renvoi')

  const orderAnonymous = await orderResendEndpoint.handler(asRequest(null, kitPayload(kitFailed), '4', 'orders'))
  check(orderAnonymous.status === 403, 'Un visiteur ne renvoie pas une commande')
  const orderEditorCalls = calls.length
  const freshOrder = {
    id: 9,
    paymentStatus: 'paid' as const,
    customerEmailSent: false,
    staffEmailSent: false,
    emailsStartedAt: null as string | null,
    adminNote: null as string | null,
  }
  const orderEditor = await orderResendEndpoint.handler(asRequest({ role: 'editor' }, kitPayload(freshOrder), '9', 'orders'))
  const orderBody = (await orderEditor.json()) as { customerSent: boolean; staffSent: boolean }
  check(orderEditor.status === 200 && orderBody.customerSent && orderBody.staffSent, 'Un éditeur peut renvoyer une commande')
  check(calls.length === orderEditorCalls + 2, 'Le bouton commande appelle bien les deux envois manquants')

  setMailEnv()
  let transientTries = 0
  deliver = () => {
    transientTries += 1
    return transientTries < 3 ? new Response('slow', { status: 429 }) : new Response('{}', { status: 200 })
  }
  const retryStart = calls.length
  const recovered = await sendBookingEmails(
    {
      toCustomer: 'client@example.com',
      firstName: 'Léa',
      lastName: 'Martin',
      workshopTitle: 'Atelier test',
      whenLabel: 'Date à confirmer',
      participants: 2,
      paidCents: 5000,
      balanceCents: 0,
      totalCents: 5000,
      place: 'Atelier UNICA',
      reservationId: 42,
    },
    { customer: true, staff: false },
  )
  check(recovered.customer.sent === true && recovered.staff.skipped === true, 'Une erreur temporaire peut aboutir au troisième essai')
  check(calls.length === retryStart + 3, 'Le client est retenté jusqu’au succès, Marie n’est pas appelée')
  check(calls[retryStart]?.text.includes('Lieu : Atelier UNICA'), 'Le lieu figure dans la confirmation')

  deliver = () => new Response('{}', { status: 200 })
  const onsiteStore = reservationPayload(reservationDoc({
    paymentStatus: 'unpaid',
    payOnSite: true,
    paidCents: 0,
    balanceCents: 5000,
    totalCents: 5000,
  }))
  const onsiteCalls = calls.length
  const onsite = await resendReservationEmails(onsiteStore.payload as never, 7)
  check(onsite.body.customerSent === true && onsite.body.staffSent === true, 'Une réservation sur place envoie client et Marie dès la confirmation')
  check(calls[onsiteCalls]?.text.includes('règlement se fera sur place'), 'Le client n’est pas présenté comme déjà payé')
  check(calls[onsiteCalls + 1]?.subject.includes('encaisser sur place') === true, 'Marie est prévenue avant l’encaissement')
  const onsiteAgain = calls.length
  const onsiteDuplicate = await resendReservationEmails(onsiteStore.payload as never, 7)
  check(calls.length === onsiteAgain && onsiteDuplicate.body.message === ALREADY_SENT_MESSAGE, 'Un second passage ne renvoie pas la réservation sur place')

} catch (error) {
  failures.push(error instanceof Error ? error.stack || error.message : String(error))
} finally {
  globalThis.fetch = originalFetch
  restoreEnv()
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

console.log('Renvoi d’e-mails : échec puis succès simulés, sans appel réel à Resend.')
process.exit(0)
