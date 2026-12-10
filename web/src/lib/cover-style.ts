import type { CSSProperties } from 'react'

export const coverStyle = (x = 50, y = 50, zoom = 1): CSSProperties => ({
  objectFit: 'cover',
  objectPosition: `${x}% ${y}%`,
  transformOrigin: `${x}% ${y}%`,
  transform: `scale(${zoom})`,
  ['--cover-zoom' as string]: String(zoom),
})
