import type { Payload } from 'payload'

export type PaymentSettings = {
  onlineFullEnabled: boolean
  depositEnabled: boolean
  onSiteEnabled: boolean
}

/** Intégralité en ligne ouverte. Acompte et paiement sur place fermés tant que Marie ne les rouvre pas. */
export const defaultPaymentSettings: PaymentSettings = {
  onlineFullEnabled: true,
  depositEnabled: false,
  onSiteEnabled: false,
}

export async function getPaymentSettings(payload: Payload): Promise<PaymentSettings> {
  try {
    const doc = await payload.findGlobal({ slug: 'reglages-reservation', overrideAccess: true })
    return {
      onlineFullEnabled: doc.onlineFullEnabled !== false,
      depositEnabled: doc.depositEnabled === true,
      onSiteEnabled: doc.onSiteEnabled === true,
    }
  } catch {
    return defaultPaymentSettings
  }
}
