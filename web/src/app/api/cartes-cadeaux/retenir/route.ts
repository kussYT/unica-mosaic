import { NextResponse } from 'next/server'

import { reserveGiftCardAmount } from '@/lib/gift-cards'
import { staffPayload } from '@/lib/gift-card-staff'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const payload = await staffPayload(request)
  if (!payload) return NextResponse.json({ error: 'Connexion atelier requise.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Demande illisible.' }, { status: 400 })
  try {
    const result = await reserveGiftCardAmount(payload, {
      code: String(body.code || ''),
      cents: body.cents,
      reservationId: body.reservationId ?? null,
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Carte indisponible pour ce montant.'
    return NextResponse.json({ ok: false, error: message }, { status: 409 })
  }
}
