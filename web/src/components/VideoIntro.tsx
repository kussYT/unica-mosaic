'use client'

import { useLayoutEffect, useState } from 'react'

/** Décision du document courant. Un rechargement recrée le module ; une navigation interne le conserve. */
let arrivalDecision: boolean | null = null

function isHomePath(pathname: string) {
  return pathname === '/' || pathname === ''
}

/** Vrai pour un premier arrivage ou un rafraîchissement de l’accueil, faux pour une navigation interne. */
function arrivalShouldPlay() {
  if (window.location.hash || new URLSearchParams(window.location.search).has('apercu')) return false
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (entry) {
    try {
      if (!isHomePath(new URL(entry.name).pathname)) return false
    } catch {
      if (!isHomePath(window.location.pathname)) return false
    }
    if (entry.type === 'back_forward') return false
    if (entry.type === 'reload') return true
  } else if (!isHomePath(window.location.pathname)) {
    return false
  }
  if (!document.referrer) return true
  try {
    return new URL(document.referrer).origin !== window.location.origin
  } catch {
    return true
  }
}

/** Film dans le visuel d’accueil. Il ne couvre ni le menu ni les accès de la page. */
export function VideoIntro({ video, poster = '/media/intro-unica-poster.webp' }: {
  video?: { url: string; mimeType: string }
  poster?: string
}) {
  const [playing, setPlaying] = useState(false)

  useLayoutEffect(() => {
    if (arrivalDecision !== null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    arrivalDecision = arrivalShouldPlay() && !reduced
    if (arrivalDecision) setPlaying(true)
  }, [])

  if (!playing) return null

  return (
    <video
      className="hero-film"
      autoPlay
      muted
      playsInline
      poster={poster}
      onEnded={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    >
      <source src={video?.url ?? '/media/intro-unica.mp4'} type={video?.mimeType ?? 'video/mp4'} />
    </video>
  )
}
