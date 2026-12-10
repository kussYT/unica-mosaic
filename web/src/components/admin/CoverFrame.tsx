'use client'

import { useField } from '@payloadcms/ui'
import { useEffect, useRef, useState } from 'react'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function Frame({
  label, ratio, url, x, y, zoom, active, onDrag,
}: {
  label: string
  ratio: number
  url: string
  x: number
  y: number
  zoom: number
  active: boolean
  onDrag: (dx: number, dy: number, width: number, height: number) => void
}) {
  const frame = useRef<HTMLDivElement>(null)
  const start = useRef<{ px: number; py: number } | null>(null)
  return (
    <figure style={{ margin: 0 }}>
      <figcaption className="field-label">{label}</figcaption>
      <div
        ref={frame}
        onPointerDown={(event) => {
          start.current = { px: event.clientX, py: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const box = frame.current
          const origin = start.current
          if (!box || !origin) return
          const rect = box.getBoundingClientRect()
          onDrag(event.clientX - origin.px, event.clientY - origin.py, rect.width, rect.height)
          start.current = { px: event.clientX, py: event.clientY }
        }}
        onPointerUp={() => {
          start.current = null
        }}
        style={{
          width: 320,
          aspectRatio: String(ratio),
          overflow: 'hidden',
          borderRadius: 16,
          cursor: active ? 'grab' : 'default',
          touchAction: 'none',
          background: '#59003D',
          border: '2px solid #59003D',
        }}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: `${x}% ${y}%`,
            transform: `scale(${zoom})`,
            transformOrigin: `${x}% ${y}%`,
            pointerEvents: 'none',
          }}
        />
      </div>
    </figure>
  )
}

export function CoverFrame() {
  const coverField = useField<unknown>({ path: 'cover' })
  const cover = coverField.value
  const xField = useField<number>({ path: 'coverX' })
  const yField = useField<number>({ path: 'coverY' })
  const zoomField = useField<number>({ path: 'coverZoom' })
  const x = typeof xField.value === 'number' ? xField.value : 50
  const y = typeof yField.value === 'number' ? yField.value : 50
  const zoom = typeof zoomField.value === 'number' && zoomField.value >= 1 ? zoomField.value : 1
  const [url, setUrl] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const point = useRef({ x, y })
  point.current = { x, y }
  const coverId = typeof cover === 'object' && cover && 'id' in cover ? (cover as { id: number }).id : cover

  useEffect(() => {
    if (typeof cover === 'object' && cover && 'url' in cover && typeof (cover as { url?: string }).url === 'string') {
      setUrl((cover as { url: string }).url)
      return
    }
    if (typeof coverId !== 'number' && typeof coverId !== 'string') {
      setUrl(null)
      return
    }
    let ignore = false
    fetch(`/api/media/${coverId}?depth=0`, { credentials: 'include' })
      .then((response) => response.ok ? response.json() : null)
      .then((doc: { url?: string } | null) => {
        if (!ignore) setUrl(doc?.url ?? null)
      })
      .catch(() => {
        if (!ignore) setUrl(null)
      })
    return () => {
      ignore = true
    }
  }, [cover, coverId])

  const drag = (dx: number, dy: number, width: number, height: number) => {
    const nextX = clamp(point.current.x - (dx / width) * 100 / zoom, 0, 100)
    const nextY = clamp(point.current.y - (dy / height) * 100 / zoom, 0, 100)
    xField.setValue(Math.round(nextX))
    yField.setValue(Math.round(nextY))
  }

  return (
    <div className="field-type">
      <p className="field-label">Aperçu de la carte</p>
      {url ? (
        <>
          <Frame label="Ce que les visiteurs voient" ratio={280 / 250} url={url} x={x} y={y} zoom={zoom} active={editing} onDrag={editing ? drag : () => undefined} />
          {editing ? (
            <label className="field-label" htmlFor="cover-zoom" style={{ display: 'block', marginTop: 12 }}>
              Zoom
              <input
                id="cover-zoom"
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(event) => zoomField.setValue(Number(event.target.value))}
              />
            </label>
          ) : null}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="button" onClick={() => setEditing((value) => !value)} style={{
              background: '#59003d', color: '#ffe14d', border: 0, borderRadius: 999, padding: '12px 18px', fontWeight: 700, cursor: 'pointer',
            }}>
              {editing ? 'Fermer le recadrage' : 'Recadrer'}
            </button>
            <button
              type="button"
              className="btn btn--style-secondary btn--size-small"
              onClick={() => {
                xField.setValue(50)
                yField.setValue(50)
                zoomField.setValue(1)
              }}
            >
              Réinitialiser
            </button>
          </div>
          <p className="field-description">
            {editing
              ? 'Glissez la photo dans le cadre, puis zoomez. Enregistrez la fiche pour publier ce cadrage.'
              : 'Le cadre est celui de la carte publiée. Recadrer se fait ici, sans ouvrir le média.'}
          </p>
        </>
      ) : (
        <p className="field-description">Choisissez la photo juste au-dessus. Le recadrage se fait ensuite ici.</p>
      )}
    </div>
  )
}
