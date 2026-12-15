import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { confirmGiftCardPurchase } from '@/lib/gift-cards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const sessionId = body && typeof body === 'object' ? String(body.sessionId || '') : ''
  if (!sessionId.startsWith('cs_')) {
    return NextResponse.json({ error: 'Session de paiement inconnue.' }, { status: 400 })
  }
  try {
    const payload = await getPayload({ config })
    const result = await confirmGiftCardPurchase(payload, sessionId)
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Confirmation impossible.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
