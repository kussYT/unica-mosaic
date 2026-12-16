'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { SessionClosureError, setSessionClosed } from '@/lib/session-closure'

export type CloseSessionResult = { success?: string; error?: string }

export async function closeSessionAction(_state: CloseSessionResult, form: FormData): Promise<CloseSessionResult> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { error: 'Connectez-vous au back-office pour continuer.' }

  const rawId = String(form.get('sessionId') || '')
  if (!/^\d+$/.test(rawId)) return { error: 'Séance introuvable.' }
  const closed = form.get('closed') === '1'

  try {
    const success = await setSessionClosed(payload, Number(rawId), closed)
    revalidatePath('/admin')
    revalidatePath('/admin/calendrier')
    return { success }
  } catch (error) {
    if (error instanceof SessionClosureError) return { error: error.message }
    payload.logger.error({ err: error, sessionId: rawId }, 'Fermeture de séance')
    return { error: 'La séance n’a pas pu être mise à jour.' }
  }
}
