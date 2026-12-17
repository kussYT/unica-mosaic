import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { customerCourriers, fillMail, kitCustomerBody, kitCustomerSubject, reservationCustomerBody, reservationCustomerSubject } from '@/lib/mail-template'
import { sendBookingEmails } from '@/lib/mail'

export const dynamic = 'force-dynamic'

const sample = {
  prenom: 'Camille',
  nom: 'Martin',
  atelier: 'Atelier PIXEL KIDS',
  date: 'samedi 20 décembre 2026, 14:00 – 16:00',
  participants: '2',
  paye: '70,00 €',
  solde: '0,00 €',
  pratiques: 'Tenue qui peut être tachée.',
  kit: 'Kit mosaïque',
  quantite: '1',
}

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await nextHeaders() })
  if (!user || !userRole(user)) {
    return Response.json({ message: 'Connectez-vous au back-office.' }, { status: 403 })
  }
  const body = (await request.json().catch(() => null)) as { action?: string } | null
  const action = body?.action
  if (action === 'defaut') {
    await payload.updateGlobal({
      slug: 'courriers',
      overrideAccess: false,
      user,
      data: {
        reservationSubject: reservationCustomerSubject,
        reservationBody: reservationCustomerBody,
        kitSubject: kitCustomerSubject,
        kitBody: kitCustomerBody,
      },
    })
    return Response.json({ message: 'Textes d’origine rétablis. Enregistrez la page si elle affiche encore l’ancien texte.' })
  }
  const courrier = await customerCourriers(payload)
  if (action === 'apercu') {
    return Response.json({
      reservation: { subject: courrier.reservationSubject, text: fillMail(courrier.reservationBody, sample) },
      kit: {
        subject: courrier.kitSubject,
        text: fillMail(courrier.kitBody, { prenom: sample.prenom, nom: sample.nom, kit: sample.kit, quantite: sample.quantite, paye: sample.paye }),
      },
    })
  }
  if (action === 'essai') {
    const to = typeof user.email === 'string' ? user.email.trim() : ''
    if (!to) return Response.json({ message: 'Votre compte n’a pas d’adresse e-mail.' }, { status: 409 })
    const result = await sendBookingEmails(
      {
        toCustomer: to,
        firstName: 'Camille',
        lastName: 'Martin',
        workshopTitle: 'Atelier test',
        whenLabel: sample.date,
        participants: 1,
        paidCents: 3500,
        balanceCents: 0,
        totalCents: 3500,
        paymentStatus: 'paid',
        subjectPrefix: '[Essai] ',
        reservationId: 'essai',
      },
      { customer: true, staff: false },
      { subject: courrier.reservationSubject, text: fillMail(courrier.reservationBody, sample) },
    )
    return Response.json({
      message: result.customer.sent
        ? 'Essai accepté par le prestataire. La livraison dans la boîte n’est pas confirmée ici.'
        : result.customer.reason || 'L’essai n’a pas été accepté.',
    }, { status: result.customer.sent ? 200 : 502 })
  }
  return Response.json({ message: 'Action inconnue.' }, { status: 400 })
}
