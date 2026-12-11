'use client'

import { useState } from 'react'
import Image, { getImageProps } from 'next/image'
import type { CSSProperties, SyntheticEvent } from 'react'

const loaded = new Set<string>()
const sizes = '(max-width: 420px) 34vw, 240px'

/** Le slash final provoque une redirection que l’optimiseur d’images refuse. */
function stillSrc(src: string) {
  return src.startsWith('/api/media/') ? src.replace(/\/+$/, '') : src
}

/** Précharge uniquement les photos du mois affiché, jamais les vidéos. */
export function preloadActivityImage(src: string) {
  const url = stillSrc(src)
  if (!url || loaded.has(url)) return
  const { props } = getImageProps({ alt: '', src: url, fill: true, sizes })
  const img = new window.Image()
  img.decoding = 'async'
  img.onload = () => {
    if (img.naturalWidth > 0) loaded.add(url)
  }
  if (props.srcSet) img.srcset = props.srcSet
  img.src = props.src || url
}

export function ActivityStill({ src, alt, style }: { src: string; alt: string; style: CSSProperties }) {
  const url = stillSrc(src)
  const [readySrc, setReadySrc] = useState<string | null>(() => loaded.has(url) ? url : null)
  if (loaded.has(url) && readySrc !== url) setReadySrc(url)
  const ready = readySrc === url || loaded.has(url)
  const mark = (event: SyntheticEvent<HTMLImageElement>) => {
    if (event.currentTarget.naturalWidth <= 0) return
    loaded.add(url)
    setReadySrc(url)
  }

  return (
    <Image
      src={url}
      alt={alt}
      fill
      sizes={sizes}
      loading="eager"
      className={ready ? 'is-ready' : undefined}
      style={style}
      onLoad={mark}
    />
  )
}
