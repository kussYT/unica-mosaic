import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { createGiftCardPurchase } from '@/lib/gift-cards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Demande illisible.' }, { status: 400 })
  }
  try {
    const payload = await getPayload({ config })
    const result = await createGiftCardPurchase(payload, {
      theme: body.theme,
      kind: body.kind,
      workshopId: body.workshopId,
      amountCents: body.amountCents,
      buyerName: String(body.buyerName || ''),
      recipientName: body.recipientName ? String(body.recipientName) : '',
      fromName: String(body.fromName || ''),
      deliveryEmail: String(body.deliveryEmail || ''),
      message: body.message ? String(body.message) : '',
    })
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Achat impossible.'
    const status = message.includes('pas ouverte') ? 403 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
