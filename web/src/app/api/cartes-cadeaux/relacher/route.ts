import { NextResponse } from 'next/server'

import { releaseGiftCardHold } from '@/lib/gift-cards'
import { staffPayload } from '@/lib/gift-card-staff'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const payload = await staffPayload(request)
  if (!payload) return NextResponse.json({ error: 'Connexion atelier requise.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const holdId = body && typeof body === 'object' ? String(body.holdId || '') : ''
  if (!holdId) return NextResponse.json({ error: 'Retenue inconnue.' }, { status: 400 })
  const result = await releaseGiftCardHold(payload, holdId)
  return NextResponse.json(result)
}
