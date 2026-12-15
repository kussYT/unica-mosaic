import { NextResponse } from 'next/server'

import { confirmGiftCardRedemption } from '@/lib/gift-cards'
import { staffPayload } from '@/lib/gift-card-staff'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const payload = await staffPayload(request)
  if (!payload) return NextResponse.json({ error: 'Connexion atelier requise.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const holdId = body && typeof body === 'object' ? String(body.holdId || '') : ''
  if (!holdId) return NextResponse.json({ error: 'Retenue inconnue.' }, { status: 400 })
  try {
    const result = await confirmGiftCardRedemption(payload, { holdId, note: body.note ? String(body.note) : '' })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Carte indisponible pour ce montant.'
    return NextResponse.json({ ok: false, error: message }, { status: 409 })
  }
}
