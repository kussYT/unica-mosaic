'use client'

import { useField } from '@payloadcms/ui'

import { cardTones } from '@/lib/card-tones'

export function ToneCell({ cellData }: { cellData?: string | null }) {
  const tone = cardTones.find((item) => item.value === cellData)
  if (!tone) return <span>—</span>
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 16, height: 16, borderRadius: 4, background: tone.bg, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.15)' }} />
      {tone.label}
    </span>
  )
}

export function ToneField() {
  const toneField = useField<string>({ path: 'tone' })
  const titleField = useField<string>({ path: 'title' })
  const value = toneField.value
  const title = titleField.value
  const current = cardTones.find((tone) => tone.value === value) ?? cardTones[0]
  const name = typeof title === 'string' && title.trim() ? title.trim() : 'Titre de l’atelier'

  return (
    <div className="field-type">
      <p className="field-label">Couleur de la carte</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {cardTones.map((tone) => (
          <button
            key={tone.value}
            type="button"
            aria-pressed={tone.value === current.value}
            aria-label={tone.label}
            title={tone.label}
            onClick={() => toneField.setValue(tone.value)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              width: 72,
              padding: 6,
              borderRadius: 12,
              background: '#fff',
              border: tone.value === current.value ? '3px solid #111' : '2px solid rgba(89,0,61,.2)',
              cursor: 'pointer',
            }}
          >
            <span style={{ width: '100%', height: 28, borderRadius: 8, background: tone.bg }} />
            <span style={{ fontSize: 10, lineHeight: 1.2, color: '#59003d' }}>{tone.label}</span>
          </button>
        ))}
      </div>
      <p className="field-description">{current.label}. Aperçu de la carte publiée.</p>
      <article style={{ maxWidth: 280, marginTop: 8, borderRadius: 18, overflow: 'hidden', background: current.bg, color: current.fg }}>
        <div style={{ height: 92, background: 'rgba(0,0,0,.12)' }} />
        <div style={{ padding: '14px 16px 18px' }}>
          <p style={{ margin: 0, fontSize: 10, letterSpacing: '.12em', fontWeight: 700 }}>ATELIER</p>
          <h3 style={{ margin: '6px 0 0', fontFamily: 'Georgia, serif', fontSize: 28, lineHeight: 1, fontWeight: 500 }}>{name}</h3>
        </div>
      </article>
    </div>
  )
}
