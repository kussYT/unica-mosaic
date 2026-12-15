import { Fragment } from 'react'
import type { EditorialImage, EditorialSection } from '@/data/editorial-content'
import { appliedCover } from '@/lib/cover-style'

export function EditorialLines({ text }: { text: string }) {
  return text.split('\n').map((line, index) => (
    <Fragment key={index}>{index > 0 && <br />}{line}</Fragment>
  ))
}

export function EditorialPhoto({ photo, className, eager }: {
  photo: EditorialImage
  className?: string
  eager?: boolean
}) {
  const style = appliedCover(photo)
  if (!style) {
    return <img className={className} src={photo.url} alt={photo.alt}
      width={photo.width} height={photo.height} loading={eager ? 'eager' : 'lazy'} />
  }
  return (
    <span className={className} style={{ display: 'block', overflow: 'hidden' }}>
      <img src={photo.url} alt={photo.alt} width={photo.width} height={photo.height}
        loading={eager ? 'eager' : 'lazy'} style={{ width: '100%', height: '100%', ...style }} />
    </span>
  )
}

export function EditorialSections({ sections, preview }: { sections: EditorialSection[]; preview?: string }) {
  return sections.map(({ id, title, text, photo }, index) => (
    <section className={`section wrap editorial-section${photo ? ' split' : ''}`} key={id ?? index} data-preview-section={index === 0 && preview ? `${preview}-blocs` : undefined}>
      <div>
        <h2>{title}</h2>
        {text && <p><EditorialLines text={text} /></p>}
      </div>
      {photo && <EditorialPhoto photo={photo} />}
    </section>
  ))
}
