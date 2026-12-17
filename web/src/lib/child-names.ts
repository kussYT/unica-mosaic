/** Pixel Kids seulement. Un prénom par place, rien d’autre. */

export class ChildNamesError extends Error {}

export const isPixelKidsWorkshop = (title?: string | null) =>
  typeof title === 'string' && /pixel kids/i.test(title)

/** Un prénom : lettres, trait d’union ou apostrophe. Pas d’espace, de chiffre, ni d’adresse. */
const FIRST_NAME = /^(?=.{1,40}$)[\p{L}][\p{L}’'-]*$/u

const asList = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map((item) => (typeof item === 'string' ? item.trim() : ''))
  if (typeof raw === 'string') return raw.split(/\r?\n/).map((item) => item.trim()).filter((item) => item.length > 0)
  return []
}

/**
 * Atelier adulte : rien n’est enregistré.
 * Pixel Kids : exactement un prénom non vide par place.
 * Le texte stocké met un prénom par ligne.
 */
export function childFirstNamesForBooking(title: string, seats: number, raw: unknown): string | undefined {
  if (!isPixelKidsWorkshop(title)) return undefined
  const names = asList(raw)
  const missing = !Number.isInteger(seats) || seats < 1 || names.length !== seats || names.some((name) => !FIRST_NAME.test(name))
  if (missing) {
    throw new ChildNamesError(
      seats === 1
        ? 'Indiquez le prénom de l’enfant.'
        : `Indiquez le prénom de chacun des ${seats} enfants, un par place.`,
    )
  }
  return names.join('\n')
}

/** Une seule ligne pour les courriers. Vide si la fiche n’a pas de prénoms. */
export function childNamesMailValue(stored?: string | null): string {
  const names = (stored || '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => FIRST_NAME.test(item))
  return names.join(', ')
}
