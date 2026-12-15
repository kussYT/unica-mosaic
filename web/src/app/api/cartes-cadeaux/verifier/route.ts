import { getPayload } from 'payload'
import { NextResponse } from 'next/server'

import config from '@payload-config'
import { verifyGiftCardCodeLimited } from '@/lib/gift-cards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const code = body && typeof body === 'object' ? String(body.code || '') : ''
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const callerKey = forwarded || request.headers.get('x-real-ip') || 'anonymous'
  const payload = await getPayload({ config })
  const result = await verifyGiftCardCodeLimited(payload, { code, callerKey })
  if ('limited' in result && result.limited) {
    return NextResponse.json({ ok: false }, { status: 429 })
  }
  const { ok, ...rest } = result
  if (!ok) return NextResponse.json({ ok: false })
  return NextResponse.json({ ok: true, ...rest })
}
