import type { Payload } from 'payload'

/** Texte publié par défaut. Marie peut le réécrire ; l’heure affichée, elle, suit le délai. */
export const defaultArrivalNotice = `On arrive 15 minutes avant, les artistes !

Merci d’arriver 15 minutes avant le début de votre atelier, histoire de s’installer tranquillement et de profiter pleinement de chaque instant créatif. On compte sur votre ponctualité !`

export const defaultArrivalLeadMinutes = 15

/** « Recolle-toi meuf » dit « les meufs ». Les autres ateliers gardent le texte publié. */
export const arrivalNoticeForWorkshop = (notice: string, workshopTitle?: string | null) => {
  const text = notice.trim()
  if (!workshopTitle || !/recolle-toi meuf/i.test(workshopTitle)) return text
  return text.replaceAll('les artistes', 'les meufs')
}

export type ArrivalCopy = {
  leadMinutes: number
  notice: string
}

export const defaultArrivalCopy: ArrivalCopy = {
  leadMinutes: defaultArrivalLeadMinutes,
  notice: defaultArrivalNotice,
}

export const arrivalLeadMinutes = (value: unknown) => {
  const minutes = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(minutes)) return defaultArrivalLeadMinutes
  return Math.min(180, Math.max(0, Math.round(minutes)))
}

/** Heure d’arrivée en Europe/Paris : début de l’atelier moins N minutes. */
export const arrivalClock = (startsAt: string, leadMinutes: number) => {
  const start = new Date(startsAt)
  if (Number.isNaN(start.getTime())) return ''
  const arrival = new Date(start.getTime() - arrivalLeadMinutes(leadMinutes) * 60_000)
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(arrival)
}

export async function getArrivalCopy(payload: Payload): Promise<ArrivalCopy> {
  try {
    const doc = await payload.findGlobal({ slug: 'reglages-reservation', overrideAccess: true })
    const notice = typeof doc.arrivalNotice === 'string' ? doc.arrivalNotice.trim() : ''
    return {
      leadMinutes: arrivalLeadMinutes(doc.arrivalLeadMinutes),
      notice: notice || defaultArrivalNotice,
    }
  } catch {
    return defaultArrivalCopy
  }
}
