import { getPayload, type Payload } from 'payload'

import { userRole } from '@/access/roles'
import config from '@payload-config'

export async function staffPayload(request: Request): Promise<Payload | null> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!userRole(user)) return null
  return payload
}
