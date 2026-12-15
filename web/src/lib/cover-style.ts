import type { CSSProperties } from 'react'

export type Frame = { x: number; y: number; zoom: number }

export const coverStyle = (x = 50, y = 50, zoom = 1): CSSProperties => ({
  objectFit: 'cover',
  objectPosition: `${x}% ${y}%`,
  transformOrigin: `${x}% ${y}%`,
  transform: `scale(${zoom})`,
  ['--cover-zoom' as string]: String(zoom),
})

const axis = (value: unknown, fallback: number) => {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  return Number.isFinite(number) ? number : fallback
}

export function framePoint(value: unknown): Frame {
  const point = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const zoom = axis(point.zoom, 1)
  return {
    x: axis(point.x, 50),
    y: axis(point.y, 50),
    zoom: zoom >= 1 ? zoom : 1,
  }
}

export function framesMap(value: unknown): Record<string, Frame> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([id, frame]) => [id, framePoint(frame)]))
}

export function frameFromFields(source: Record<string, unknown>, name: string): Frame {
  return framePoint({ x: source[`${name}X`], y: source[`${name}Y`], zoom: source[`${name}Zoom`] })
}

export function appliedCover(frame?: Partial<Frame> | null): CSSProperties | undefined {
  const point = framePoint(frame)
  if (point.x === 50 && point.y === 50 && point.zoom === 1) return undefined
  return coverStyle(point.x, point.y, point.zoom)
}
