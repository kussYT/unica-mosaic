'use client'

import { useState } from 'react'
import Image, { getImageProps } from 'next/image'
import type { CSSProperties } from 'react'

const loaded = new Set<string>()
const sizes = '(max-width: 420px) 34vw, 240px'

function optimizable(src: string) {
  return src.startsWith('/api/media/')
}

/** Précharge uniquement les photos du mois affiché, jamais les vidéos. */
export function preloadActivityImage(src: string) {
  if (!src || loaded.has(src)) return
  const img = new window.Image()
  img.decoding = 'async'
  const done = () => loaded.add(src)
  img.onload = done
  if (optimizable(src)) {
    const { props } = getImageProps({ alt: '', src, fill: true, sizes })
    if (props.srcSet) img.srcset = props.srcSet
    img.src = props.src
    return
  }
  img.src = src
}

export function ActivityStill({ src, alt, style }: { src: string; alt: string; style: CSSProperties }) {
  const [readySrc, setReadySrc] = useState<string | null>(() => loaded.has(src) ? src : null)
  if (loaded.has(src) && readySrc !== src) setReadySrc(src)
  const ready = readySrc === src || loaded.has(src)
  const mark = () => {
    loaded.add(src)
    setReadySrc(src)
  }

  if (optimizable(src)) {
    return (
      <Image
        src={src}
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

  return (
    <img
      src={src}
      alt={alt}
      width={960}
      height={1280}
      decoding="async"
      className={ready ? 'is-ready' : undefined}
      style={style}
      ref={(node) => {
        if (node?.complete && node.naturalWidth > 0) mark()
      }}
      onLoad={mark}
    />
  )
}
