'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'

import { userRole } from '@/access/roles'
import { syncSessionAvailability } from '@/lib/availability'
import { getStripe } from '@/lib/stripe'
import { refundCollectedAmount } from '@/lib/stripe-refund'
import {
  applyStaffCancellation,
  CANCELLATION_REFUSED,
} from '@/lib/staff-registration-cancel'

export async function cancelRegistrationAction(
  _state: { success?: string; error?: string },
  formData: FormData,
): Promise<{ success?: string; error?: string }> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || !userRole(user)) return { error: CANCELLATION_REFUSED }

  const rawId = formData.get('reservationId')
  if (typeof rawId !== 'string' || !/^[1-9]\d{0,9}$/.test(rawId)) return { error: CANCELLATION_REFUSED }

  const reservation = await payload.findByID({
    collection: 'reservations',
    id: rawId,
    depth: 0,
    user,
    overrideAccess: false,
  }).catch(() => null)
  if (!reservation) return { error: CANCELLATION_REFUSED }

  const sessionId = typeof reservation.session === 'object' ? reservation.session?.id : reservation.session
  if (sessionId == null) return { error: CANCELLATION_REFUSED }

  const outcome = await applyStaffCancellation({
    actor: user,
    reservation,
    refund: async (request) => {
      const stripe = getStripe()
      return refundCollectedAmount(
        {
          refunds: {
            create: (params, options) => stripe.refunds.create(params, options),
          },
        },
        request,
      )
    },
    save: async (data) => {
      await payload.update({
        collection: 'reservations',
        id: reservation.id,
        depth: 0,
        user,
        overrideAccess: false,
        data,
      })
    },
    syncSeats: async () => {
      await syncSessionAvailability(payload, sessionId)
    },
  })

  if (!outcome.ok) {
    if (outcome.message !== CANCELLATION_REFUSED) {
      payload.logger.error({ reservationId: reservation.id }, outcome.message)
    }
    return { error: outcome.message }
  }

  revalidatePath('/admin/calendrier')
  return { success: outcome.message }
}
