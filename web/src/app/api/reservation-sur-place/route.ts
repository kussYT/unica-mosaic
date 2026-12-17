import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { createOnSiteBooking } from '@/lib/booking'
import { resendReservationEmails } from '@/lib/stripe-fulfillment'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Body = {
  sessionId?: number | string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  participants?: number
  childFirstNames?: unknown
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const participants = Number(body?.participants)
  if (!body?.sessionId || !Number.isSafeInteger(participants) || participants < 1) {
    return NextResponse.json({ error: 'Choisissez une date et un nombre de places.' }, { status: 400 })
  }
  try {
    const payload = await getPayload({ config })
    const result = await createOnSiteBooking(payload, {
      sessionId: body.sessionId,
      firstName: String(body.firstName || ''),
      lastName: String(body.lastName || ''),
      email: String(body.email || ''),
      phone: body.phone ? String(body.phone) : '',
      participants,
      childFirstNames: Array.isArray(body.childFirstNames) ? body.childFirstNames.filter((item): item is string => typeof item === 'string') : [],
    })
    await resendReservationEmails(payload, result.reservationId).catch((error) => {
      console.error('reservation-sur-place email', error)
    })
    return NextResponse.json({
      reservationId: result.reservationId,
      totalCents: result.quote.totalCents,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Réservation impossible.'
    console.error('reservation-sur-place', error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
