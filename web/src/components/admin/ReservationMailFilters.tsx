const base = '/admin/collections/reservations'

export function ReservationMailFilters() {
  return (
    <p className="marie-mail-filters">
      <a href={base}>Toutes les réservations</a>
      {' · '}
      <a href={`${base}?where[or][0][email][exists]=false&where[or][1][email][equals]=`}>Sans adresse e-mail</a>
      {' · '}
      <a href={`${base}?where[customerEmailSent][not_equals]=true`}>Confirmation non envoyée</a>
    </p>
  )
}
