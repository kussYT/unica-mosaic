import type { Payload } from 'payload'

export const reservationCustomerSubject = 'UNICA — confirmation de votre réservation'
export const reservationCustomerBody = `Bonjour,

Votre paiement est confirmé.

Prénom : {{prenom}}
Nom : {{nom}}
Atelier : {{atelier}}
Date : {{date}}
Participants : {{participants}}
Montant payé : {{paye}}
Solde restant : {{solde}}
Informations pratiques : {{pratiques}}
`

export const kitCustomerSubject = 'UNICA — votre commande de kit'
export const kitCustomerBody = `Bonjour,

Votre paiement est confirmé.

Prénom : {{prenom}}
Nom : {{nom}}
Kit : {{kit}}
Quantité : {{quantite}}
Montant payé : {{paye}}
Remise : à confirmer avec l’atelier. Aucun montant de livraison n’est ajouté.
`

export const fillMail = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{\s*([a-z]+)\s*\}\}/gi, (_, key: string) => values[key.toLowerCase()] ?? '')

export async function customerCourriers(payload: Payload): Promise<{
  reservationSubject: string
  reservationBody: string
  kitSubject: string
  kitBody: string
}> {
  const fallback = {
    reservationSubject: reservationCustomerSubject,
    reservationBody: reservationCustomerBody,
    kitSubject: kitCustomerSubject,
    kitBody: kitCustomerBody,
  }
  try {
    const saved = await payload.findGlobal({ slug: 'courriers', overrideAccess: true })
    return {
      reservationSubject: saved.reservationSubject?.trim() || fallback.reservationSubject,
      reservationBody: saved.reservationBody?.trim() || fallback.reservationBody,
      kitSubject: saved.kitSubject?.trim() || fallback.kitSubject,
      kitBody: saved.kitBody?.trim() || fallback.kitBody,
    }
  } catch {
    return fallback
  }
}
