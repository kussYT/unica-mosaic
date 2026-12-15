import { sendBookingEmails } from '../src/lib/mail.ts'

const result = await sendBookingEmails(
  {
    toCustomer: 'mariusfranck20@gmail.com',
    firstName: 'Pauline',
    lastName: 'Aperçu',
    workshopTitle: '[Test] Atelier fictif',
    whenLabel: 'samedi 20 décembre 2026, 14:00 – 17:00',
    participants: 2,
    paidCents: 3000,
    balanceCents: 2000,
    totalCents: 7000,
    giftCents: 2000,
    place: 'UNICA 8 Rue Jean Jaurès 59770 MARLY',
    paymentStatus: 'unpaid',
    confirmationTone: 'workshop',
    subjectPrefix: '[Aperçu] ',
    tone: 'plum',
    reservationId: 'TEST',
  },
  { customer: true, staff: false },
)

const customer = result.customer
console.log(
  JSON.stringify({
    sent: customer.sent === true,
    http: customer.status ?? null,
    id: customer.id ?? null,
    reason: customer.reason ?? null,
    staffSkipped: result.staff.skipped === true,
  }),
)
if (customer.sent !== true) process.exit(1)
