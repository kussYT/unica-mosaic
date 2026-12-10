'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { eurosToCents, StoreInputError } from '@/lib/store'

export async function updateClientPayment(reservationId: number, form: FormData): Promise<string> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return 'Connectez-vous au back-office pour continuer.'
  try {
    const paid = eurosToCents(String(form.get('paid') ?? ''))
    const balance = eurosToCents(String(form.get('balance') ?? ''))
    await payload.update({
      collection: 'reservations',
      id: reservationId,
      user,
      overrideAccess: false,
      data: { paidCents: paid, balanceCents: balance },
    })
  } catch (error) {
    if (error instanceof StoreInputError) return error.message
    return 'Le montant n’a pas pu être enregistré.'
  }
  revalidatePath(`/admin/clients/${reservationId}/`)
  return 'Montants enregistrés.'
}
