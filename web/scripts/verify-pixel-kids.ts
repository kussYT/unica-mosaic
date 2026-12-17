import { childFirstNamesForBooking, childNamesMailValue, ChildNamesError, isPixelKidsWorkshop } from '../src/lib/child-names'

const fail = (message: string): never => {
  throw new Error(message)
}

const expectThrow = (title: string, seats: number, raw: unknown) => {
  try {
    childFirstNamesForBooking(title, seats, raw)
  } catch (error) {
    if (error instanceof ChildNamesError) return
  }
  fail(`Devait refuser ${JSON.stringify(raw)} pour ${seats} place(s).`)
}

if (!isPixelKidsWorkshop('Atelier Pixel Kids')) fail('Pixel Kids non détecté.')
if (!isPixelKidsWorkshop('pixel kids du mercredi')) fail('La casse doit être ignorée.')
if (isPixelKidsWorkshop('Atelier adultes')) fail('Un atelier adulte est reconnu comme Pixel Kids.')
if (isPixelKidsWorkshop('Recolle-toi meuf')) fail('Recolle-toi meuf est reconnu comme Pixel Kids.')

const one = childFirstNamesForBooking('Pixel Kids', 1, ['Léa'])
if (one !== 'Léa') fail(`1 place : ${one}`)

const two = childFirstNamesForBooking('PIXEL KIDS', 2, ['Maël', 'Noé'])
if (two !== 'Maël\nNoé') fail(`2 places : ${two}`)

const three = childFirstNamesForBooking('Pixel Kids', 3, ['Léa', 'Noé', 'Chloé'])
if (three !== 'Léa\nNoé\nChloé') fail(`3 places : ${three}`)
if (childNamesMailValue(three) !== 'Léa, Noé, Chloé') fail('La ligne de courrier ne reprend pas les trois prénoms.')

if (childFirstNamesForBooking('Mosaïque adultes', 2, []) !== undefined) fail('L’atelier adulte ne doit rien enregistrer.')
if (childFirstNamesForBooking('Mosaïque adultes', 2, ['Léa', 'Noé']) !== undefined) {
  fail('Les prénoms envoyés sur un atelier adulte ne doivent pas être conservés.')
}

expectThrow('Pixel Kids', 2, ['Léa'])
expectThrow('Pixel Kids', 1, [''])
expectThrow('Pixel Kids', 1, ['Léa Martin'])
expectThrow('Pixel Kids', 1, ['léa@mail.fr'])
expectThrow('Pixel Kids', 1, ['8 ans'])

if (childNamesMailValue(null) !== '') fail('Une ancienne fiche vide doit rester sans ligne.')
if (childNamesMailValue('') !== '') fail('Un champ vide doit rester sans ligne.')

console.log('verify-pixel-kids: 1 place, 2 places, 3 places, adulte sans champ, prénom manquant refusé.')
