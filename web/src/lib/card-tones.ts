export const cardTones = [
  { value: 'pink', label: 'Rose', bg: '#F00087', fg: '#59003D' },
  { value: 'blush', label: 'Rose clair', bg: '#FD9EEB', fg: '#59003D' },
  { value: 'plum', label: 'Violet', bg: '#59003D', fg: '#F4E2DA' },
  { value: 'cream', label: 'Jaune', bg: '#FFE14D', fg: '#59003D' },
  { value: 'sky', label: 'Bleu ciel', bg: '#8ED0E8', fg: '#163A5F' },
  { value: 'azure', label: 'Bleu', bg: '#2F6FED', fg: '#F4E2DA' },
  { value: 'navy', label: 'Bleu nuit', bg: '#163A5F', fg: '#F4E2DA' },
  { value: 'mint', label: 'Vert d’eau', bg: '#B7E4C7', fg: '#1B4332' },
  { value: 'leaf', label: 'Vert', bg: '#2D6A4F', fg: '#F4E2DA' },
  { value: 'forest', label: 'Vert forêt', bg: '#1B4332', fg: '#F4E2DA' },
  { value: 'peach', label: 'Pêche', bg: '#FFC4A3', fg: '#59003D' },
  { value: 'orange', label: 'Orange', bg: '#F27D16', fg: '#3D2208' },
  { value: 'terracotta', label: 'Terracotta', bg: '#C65D3B', fg: '#F4E2DA' },
] as const

export type CardTone = (typeof cardTones)[number]['value']

export const toneColors = (tone: string) =>
  cardTones.find((item) => item.value === tone) ?? cardTones.find((item) => item.value === 'plum')!
