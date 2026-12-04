import Link from 'next/link'
import type { BeforeDocumentControlsServerProps } from 'payload'

export function ReservationClientLink({ id }: BeforeDocumentControlsServerProps) {
  return id == null ? null : <Link className="marie-inline-action" href={`/admin/clients/${id}/`}>Fiche client</Link>
}
