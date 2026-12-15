import { randomBytes } from 'node:crypto'

/** 32 signes, sans 0/O ni 1/I/L, pour une carte imprimée. */
export const GIFT_CARD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** 28 signes × 5 bits = 140 bits, au-dessus des 128 bits demandés. */
export const GIFT_CARD_CODE_LENGTH = 28

const GROUP = 4

export function generateGiftCardCode(): string {
  const chars: string[] = []
  while (chars.length < GIFT_CARD_CODE_LENGTH) {
    const bytes = randomBytes(32)
    for (const byte of bytes) {
      if (byte >= 256 - (256 % GIFT_CARD_ALPHABET.length)) continue
      chars.push(GIFT_CARD_ALPHABET[byte % GIFT_CARD_ALPHABET.length])
      if (chars.length === GIFT_CARD_CODE_LENGTH) break
    }
  }
  return chars.join('').replace(/(.{4})(?=.)/g, '$1-')
}

/** Met le code au format stocké. Null si la longueur ou l’alphabet ne correspond pas. */
export function normalizeGiftCardCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (raw.length !== GIFT_CARD_CODE_LENGTH) return null
  if ([...raw].some((char) => !GIFT_CARD_ALPHABET.includes(char))) return null
  return raw.replace(/(.{4})(?=.)/g, '$1-')
}

export const giftCardCodeGroupSize = GROUP
