'use client'

import { useEffect, useRef } from 'react'

export function ScrollVideo({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    let visible = false
    let painted = false
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const showFirstFrame = () => {
      if (video.currentTime < 0.001) video.currentTime = 0.001
      painted = true
      if (visible && !reduced) void video.play().catch(() => {})
    }
    video.addEventListener('loadeddata', showFirstFrame)
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting)
      if (!visible) {
        video.pause()
        return
      }
      if (reduced || !painted) return
      void video.play().catch(() => {})
    }, { threshold: 0.55 })
    observer.observe(video)
    return () => {
      observer.disconnect()
      video.removeEventListener('loadeddata', showFirstFrame)
    }
  }, [])

  const framed = src.includes('#') ? src : `${src}#t=0.001`
  return (
    <video
      ref={ref}
      className="scroll-video"
      src={framed}
      muted
      playsInline
      preload="metadata"
      controls
      aria-label={label}
    />
  )
}
