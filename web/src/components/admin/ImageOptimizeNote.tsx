'use client'

import { useFormProcessing } from '@payloadcms/ui'

export function ImageOptimizeNote() {
  const processing = useFormProcessing()
  return (
    <p style={{ margin: '0 0 1rem' }}>
      {processing
        ? 'Optimisation de la photo en cours. Patientez, les grandes photos d’iPhone prennent quelques secondes.'
        : 'Les nouvelles photos JPEG, PNG, WebP, HEIC et HEIF sont converties en WebP, limitées à 2 560 px sur le côté le plus long. Les SVG, les GIF et les vidéos MP4 (30 Mo) ne sont pas convertis.'}
    </p>
  )
}
