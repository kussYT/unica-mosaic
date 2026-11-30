'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { adjustProductStock } from '@/lib/product-inventory'
import { createStoreReservation, createStoreSession, readStockAdjustment, StoreInputError } from '@/lib/store'

export type StoreResult = { success?: string; error?: string }

export async function runStoreAction(
  operation: 'date' | 'reservation' | 'stock',
  _state: StoreResult,
  form: FormData,
): Promise<StoreResult> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { error: 'Connectez-vous au back-office pour continuer.' }
  let success: string
  try {
    switch (operation) {
      case 'date':
        success = await createStoreSession(payload, user, form)
        break
      case 'reservation':
        success = await createStoreReservation(payload, user, form)
        break
      case 'stock': {
        const { product, delta } = readStockAdjustment(form)
        const stock = await adjustProductStock(payload, product, delta)
        success = `Stock mis à jour : ${stock} en rayon.`
        break
      }
      default:
        return { error: 'Action inconnue.' }
    }
  } catch (error) {
    if (error instanceof StoreInputError) return { error: error.message }
    // The concurrent capacity check can originate from Payload or the PostgreSQL trigger.
    const expected = [
      'Plus assez de places disponibles pour cette session.',
      'Cette session est annulée.',
      'Ce produit n’est plus publié.',
      'La quantité dépasse le stock disponible.',
      'Cette quantité dépasse le stock maximum.',
    ]
    const messages = error instanceof Error
      ? [error.message, error.cause instanceof Error ? error.cause.message : ''] : []
    const message = expected.find((value) => messages.some((detail) => detail.includes(value)))
    if (message) return { error: message }
    payload.logger.error({ err: error, operation }, 'Erreur du mode magasin')
    return { error: 'L’opération n’a pas pu être enregistrée. Vérifiez les données avant de réessayer.' }
  }
  revalidatePath('/admin/magasin')
  return { success }
}
