'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { completeReservationEmail, StoreInputError } from '@/lib/store'

export type EmailSaveResult = { success: string; error?: undefined } | { error: string; success?: undefined }

export async function saveReservationEmail(_state: EmailSaveResult, form: FormData): Promise<EmailSaveResult> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { error: 'Connectez-vous au back-office pour continuer.', success: undefined }
  try {
    const success = await completeReservationEmail(payload, user, form)
    revalidatePath('/admin')
    revalidatePath('/admin/magasin')
    return { success, error: undefined }
  } catch (error) {
    if (error instanceof StoreInputError) return { error: error.message, success: undefined }
    return { error: 'L’adresse n’a pas pu être enregistrée.', success: undefined }
  }
}
