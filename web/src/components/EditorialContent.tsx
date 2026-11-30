import { Fragment } from 'react'
import type { EditorialImage, EditorialSection } from '@/lib/editorial'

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
  return <img className={className} src={photo.url} alt={photo.alt}
    width={photo.width} height={photo.height} loading={eager ? 'eager' : 'lazy'} />
}

export function EditorialSections({ sections }: { sections: EditorialSection[] }) {
  return sections.map(({ id, title, text, photo }, index) => (
    <section className={`section wrap editorial-section${photo ? ' split' : ''}`} key={id ?? index}>
      <div>
        <h2>{title}</h2>
        {text && <p><EditorialLines text={text} /></p>}
      </div>
      {photo && <EditorialPhoto photo={photo} />}
    </section>
  ))
}
