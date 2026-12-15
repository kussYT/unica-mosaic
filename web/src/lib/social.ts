export const defaultSocial = {
  instagram: 'https://www.instagram.com/unica.mosaic/?hl=fr',
  facebook: 'https://www.facebook.com/people/Unica-Mosaic/61579524047496/',
}

export function safeSocialUrl(value: unknown) {
  if (typeof value !== 'string') return ''
  const url = value.trim()
  if (!/^https:\/\/[^\s]+$/i.test(url)) return ''
  return url
}
