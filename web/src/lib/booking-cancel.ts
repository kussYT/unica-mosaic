import { createHmac, timingSafeEqual } from 'node:crypto'

export function signBookingCancellation(id: number | string, secret: string) {
  return createHmac('sha256', secret).update(`unica:checkout-cancel:${id}`).digest('hex')
}

export function canCancelBooking(id: string, token: unknown, secret: string) {
  if (!secret || !/^[1-9]\d{0,9}$/.test(id) || typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return false
  return timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(signBookingCancellation(id, secret), 'hex'))
}
