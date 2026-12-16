export type SessionClosure = 'open' | 'automatic' | 'manual' | 'cancelled'

export const sessionClosureLabel: Record<SessionClosure, string> = {
  open: 'Ouverte',
  automatic: 'Complète, places prises',
  manual: 'Fermée à la main',
  cancelled: 'Annulée',
}

export function sessionClosure(input: {
  state?: string | null
  manualFull?: boolean | null
  remainingSeats?: number | null
}): SessionClosure {
  if (input.state === 'cancelled') return 'cancelled'
  if (input.manualFull === true) return 'manual'
  if (input.state === 'full' || input.remainingSeats === 0) return 'automatic'
  return 'open'
}
