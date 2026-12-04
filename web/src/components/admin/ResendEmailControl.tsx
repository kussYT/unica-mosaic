import { ResendEmailButton } from './ResendEmailButton'

export function ResendReservationEmail({ id }: { id?: number | string | null }) {
  if (id == null) return null
  return <ResendEmailButton id={id} collection="reservations" />
}

export function ResendOrderEmail({ id }: { id?: number | string | null }) {
  if (id == null) return null
  return <ResendEmailButton id={id} collection="orders" />
}
