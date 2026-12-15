'use client'

import { useField } from '@payloadcms/ui'
import { useEffect, useRef, useState } from 'react'

import { framePoint, framesMap, type Frame } from '@/lib/cover-style'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function Preview({
  label, ratio, url, frame, active, onDrag,
}: {
  label: string
  ratio: number
  url: string
  frame: Frame
  active: boolean
  onDrag: (dx: number, dy: number, width: number, height: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const start = useRef<{ px: number; py: number } | null>(null)
  return (
    <figure style={{ margin: '12px 0 0' }}>
      <figcaption className="field-label">{label}</figcaption>
      <div
        ref={box}
        onPointerDown={(event) => {
          if (!active) return
          start.current = { px: event.clientX, py: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const origin = start.current
          const current = box.current
          if (!origin || !current) return
          const rect = current.getBoundingClientRect()
          onDrag(event.clientX - origin.px, event.clientY - origin.py, rect.width, rect.height)
          start.current = { px: event.clientX, py: event.clientY }
        }}
        onPointerUp={() => { start.current = null }}
        style={{
          width: 'min(100%, 360px)',
          aspectRatio: String(ratio),
          overflow: 'hidden',
          borderRadius: 16,
          cursor: active ? 'grab' : 'default',
          touchAction: 'none',
          background: '#59003D',
          border: '2px solid #59003D',
        }}
      >
        <img src={url} alt="" draggable={false} style={{
          width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none',
          objectPosition: `${frame.x}% ${frame.y}%`,
          transform: `scale(${frame.zoom})`,
          transformOrigin: `${frame.x}% ${frame.y}%`,
        }} />
      </div>
    </figure>
  )
}

function useMediaUrl(value: unknown) {
  const [url, setUrl] = useState<string | null>(null)
  const id = typeof value === 'object' && value && 'id' in value ? (value as { id: number | string }).id : value
  useEffect(() => {
    if (typeof value === 'object' && value && 'url' in value && typeof (value as { url?: string }).url === 'string') {
      setUrl((value as { url: string }).url)
      return
    }
    if (typeof id !== 'number' && typeof id !== 'string') {
      setUrl(null)
      return
    }
    let ignore = false
    fetch(`/api/media/${id}?depth=0`, { credentials: 'include' })
      .then((response) => response.ok ? response.json() : null)
      .then((doc: { url?: string; mimeType?: string } | null) => {
        if (!ignore) setUrl(doc?.mimeType?.startsWith('image/') ? doc.url ?? null : null)
      })
      .catch(() => { if (!ignore) setUrl(null) })
    return () => { ignore = true }
  }, [value, id])
  return url
}

function Controls({
  editing, zoom, onZoom, onToggle, onReset,
}: {
  editing: boolean
  zoom: number
  onZoom: (value: number) => void
  onToggle: () => void
  onReset: () => void
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 12 }}>
      <button type="button" onClick={onToggle} style={{
        background: '#59003d', color: '#ffe14d', border: 0, borderRadius: 999, padding: '12px 18px', fontWeight: 700, cursor: 'pointer',
      }}>
        {editing ? 'Fermer le recadrage' : 'Recadrer'}
      </button>
      <button type="button" className="btn btn--style-secondary btn--size-small" onClick={onReset}>Réinitialiser</button>
      {editing ? (
        <label className="field-label" style={{ display: 'grid', gap: 4, minWidth: 160 }}>
          Zoom
          <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(event) => onZoom(Number(event.target.value))} />
        </label>
      ) : null}
    </div>
  )
}

function SingleFrame({ path, ratio, fallback }: { path: string; ratio: number; fallback?: string }) {
  const photoField = useField<unknown>({ path })
  const xField = useField<number>({ path: `${path}X` })
  const yField = useField<number>({ path: `${path}Y` })
  const zoomField = useField<number>({ path: `${path}Zoom` })
  const frame = framePoint({ x: xField.value, y: yField.value, zoom: zoomField.value })
  const chosen = useMediaUrl(photoField.value)
  const url = chosen || fallback || null
  const [editing, setEditing] = useState(false)
  const point = useRef(frame)
  point.current = frame
  if (!url) return <p className="field-description">Choisissez la photo juste au-dessus. Le recadrage se fait ensuite ici.</p>
  const drag = (dx: number, dy: number, width: number, height: number) => {
    xField.setValue(Math.round(clamp(point.current.x - (dx / width) * 100 / frame.zoom, 0, 100)))
    yField.setValue(Math.round(clamp(point.current.y - (dy / height) * 100 / frame.zoom, 0, 100)))
  }
  return (
    <>
      <Preview label="Ce que les visiteurs voient" ratio={ratio} url={url} frame={frame} active={editing} onDrag={editing ? drag : () => undefined} />
      <Controls
        editing={editing}
        zoom={frame.zoom}
        onZoom={(value) => zoomField.setValue(value)}
        onToggle={() => setEditing((value) => !value)}
        onReset={() => { xField.setValue(50); yField.setValue(50); zoomField.setValue(1) }}
      />
      <p className="field-description">
        {editing
          ? 'Glissez la photo dans le cadre, puis zoomez. Enregistrez la page pour publier ce cadrage.'
          : chosen
            ? 'Le cadre reprend la photo publiée. Recadrer se fait ici.'
            : 'Le flyer rose s’affiche tant qu’aucune photo n’est choisie au-dessus. Recadrer se fait ici, puis enregistrez la page.'}
      </p>
    </>
  )
}

function ManyFrames({ path, ratio }: { path: string; ratio: number }) {
  const photoField = useField<unknown>({ path })
  const framesField = useField<unknown>({ path: `${path}Frames` })
  const frames = framesMap(framesField.value)
  const items = Array.isArray(photoField.value) ? photoField.value : []
  const [open, setOpen] = useState<string | null>(null)
  if (!items.length) return <p className="field-description">Choisissez les photos juste au-dessus. Chaque photo se recadre ensuite ici.</p>
  const write = (id: string, frame: Frame) => framesField.setValue({ ...frames, [id]: frame })
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {items.map((item, index) => (
        <ManyItem
          key={mediaId(item) || index}
          item={item}
          index={index}
          ratio={ratio}
          frame={frames[mediaId(item)] ?? framePoint(null)}
          editing={open === mediaId(item)}
          onToggle={() => setOpen((current) => current === mediaId(item) ? null : mediaId(item))}
          onChange={(frame) => write(mediaId(item), frame)}
        />
      ))}
    </div>
  )
}

function mediaId(value: unknown) {
  if (typeof value === 'number' || typeof value === 'string') return String(value)
  if (value && typeof value === 'object' && 'id' in value) return String((value as { id: number | string }).id)
  return ''
}

function ManyItem({
  item, index, ratio, frame, editing, onToggle, onChange,
}: {
  item: unknown
  index: number
  ratio: number
  frame: Frame
  editing: boolean
  onToggle: () => void
  onChange: (frame: Frame) => void
}) {
  const url = useMediaUrl(item)
  const point = useRef(frame)
  point.current = frame
  if (!url) return null
  const drag = (dx: number, dy: number, width: number, height: number) => {
    onChange({
      x: Math.round(clamp(point.current.x - (dx / width) * 100 / frame.zoom, 0, 100)),
      y: Math.round(clamp(point.current.y - (dy / height) * 100 / frame.zoom, 0, 100)),
      zoom: frame.zoom,
    })
  }
  return (
    <div>
      <Preview label={`Photo ${index + 1}`} ratio={ratio} url={url} frame={frame} active={editing} onDrag={editing ? drag : () => undefined} />
      <Controls
        editing={editing}
        zoom={frame.zoom}
        onZoom={(zoom) => onChange({ ...frame, zoom })}
        onToggle={onToggle}
        onReset={() => onChange({ x: 50, y: 50, zoom: 1 })}
      />
    </div>
  )
}

export function PhotoFrame({ path, field }: {
  path: string
  field?: { admin?: { custom?: { ratio?: number; many?: boolean; fallback?: string } } }
}) {
  const base = path.endsWith('Frame') ? path.slice(0, -5) : path
  const ratio = field?.admin?.custom?.ratio ?? 4 / 3
  const many = field?.admin?.custom?.many === true
  const fallback = field?.admin?.custom?.fallback
  return (
    <div className="field-type">
      {many ? <ManyFrames path={base} ratio={ratio} /> : <SingleFrame path={base} ratio={ratio} fallback={fallback} />}
    </div>
  )
}
