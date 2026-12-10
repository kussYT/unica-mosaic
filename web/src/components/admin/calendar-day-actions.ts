'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { createAppearance, createStoreSession, StoreInputError } from '@/lib/store'

export type DayResult = { success?: string; error?: string }

async function run(kind: 'date' | 'event', form: FormData): Promise<DayResult> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { error: 'Connectez-vous au back-office pour continuer.' }
  try {
    const success = kind === 'date'
      ? await createStoreSession(payload, user, form)
      : await createAppearance(payload, user, form)
    revalidatePath('/admin')
    revalidatePath('/admin/calendrier')
    return { success }
  } catch (error) {
    if (error instanceof StoreInputError) return { error: error.message }
    payload.logger.error({ err: error, kind }, 'Ajout depuis le calendrier')
    return { error: 'L’enregistrement n’a pas abouti. Vérifiez les champs.' }
  }
}

export async function addWorkshopDate(_state: DayResult, form: FormData) {
  return run('date', form)
}

export async function addCalendarEvent(_state: DayResult, form: FormData) {
  return run('event', form)
}
