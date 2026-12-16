import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { PublicGiftError, quotePublicGiftCard } from '@/lib/gift-card-public'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: { code?: string; sessionId?: number | string; participants?: number }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  const participants = Number(body?.participants)
  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  if (!body?.sessionId || !code || !Number.isSafeInteger(participants) || participants < 1) {
    return NextResponse.json({ error: 'Indiquez le code, la séance et le nombre de places.' }, { status: 400 })
  }
  try {
    const payload = await getPayload({ config })
    const caller = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'public'
    const quote = await quotePublicGiftCard(payload, {
      code,
      sessionId: body.sessionId,
      participants,
      callerKey: caller,
    })
    return NextResponse.json({
      totalCents: quote.totalCents,
      coveredCents: quote.coveredCents,
      dueCents: quote.dueCents,
      balanceAfterCents: quote.balanceAfterCents,
    })
  } catch (error) {
    const message = error instanceof PublicGiftError
      ? error.message
      : error instanceof Error
        ? error.message
        : 'Ce code cadeau n’est pas utilisable.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
