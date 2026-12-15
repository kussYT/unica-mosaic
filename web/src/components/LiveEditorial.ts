'use client'

import { useEffect, useState } from 'react'

import { editorial, type EditorialPage } from '@/data/editorial'
import { resolveEditorial, type EditorialData } from '@/data/editorial-content'

export function useEditorial<P extends EditorialPage>(slug: P, saved: EditorialData) {
  const [live, setLive] = useState<EditorialData | null>(null)

  useEffect(() => {
    const parent = window.opener || window.parent
    const origin = window.location.origin
    if (parent === window || new URLSearchParams(location.search).get('apercu') !== slug) return

    let active = true
    let listener: ((event: MessageEvent) => void) | undefined
    void import('@payloadcms/live-preview').then(({ mergeData, isLivePreviewEvent, ready }) => {
      if (!active) return
      let previousData = saved
      let initialized = false
      let lastSection: string | undefined
      const sections = editorial[slug].sections
      let nextUpdate = Promise.resolve()
      listener = (event) => {
        if (event.source !== parent || !isLivePreviewEvent(event, origin) || event.data.globalSlug !== slug) return
        const { data, locale } = event.data
        nextUpdate = nextUpdate.then(async () => {
          if (!active) return
          const next = await mergeData({
            serverURL: origin, globalSlug: slug, locale, incomingData: data, initialData: previousData, depth: 1,
          })
          if (!active) return
          if (!next || typeof next !== 'object' || 'errors' in next) throw new Error('Données d’aperçu indisponibles.')
          const index = sections.findIndex(({ fields }) => Object.keys(fields).some((key) =>
            JSON.stringify(previousData[key]) !== JSON.stringify(next[key]),
          ))
          const section = index >= 0 ? String(index)
            : JSON.stringify(previousData.extraSections) !== JSON.stringify(next.extraSections) ? 'blocs' : undefined
          previousData = next
          setLive(next)
          if (initialized && section !== undefined && section !== lastSection) {
            lastSection = section
            requestAnimationFrame(() => {
              document.querySelector(`[data-preview-section="${slug}-${section}"]`)?.scrollIntoView({ block: 'start' })
            })
          }
          initialized = true
        }).catch((error) => console.error('Aperçu UNICA indisponible', error))
      }
      window.addEventListener('message', listener)
      ready({ serverURL: origin })
    })
    return () => {
      active = false
      if (listener) window.removeEventListener('message', listener)
    }
  }, [saved, slug])

  return resolveEditorial(slug, live ?? saved)
}

export function useLiveDocument<T extends object>(slug: string, saved: T): T {
  const [live, setLive] = useState<T | null>(null)

  useEffect(() => {
    const parent = window.opener || window.parent
    const origin = window.location.origin
    if (parent === window || new URLSearchParams(location.search).get('apercu') !== slug) return

    let active = true
    let listener: ((event: MessageEvent) => void) | undefined
    void import('@payloadcms/live-preview').then(({ mergeData, isLivePreviewEvent, ready }) => {
      if (!active) return
      let previousData: object = saved
      listener = (event) => {
        if (event.source !== parent || !isLivePreviewEvent(event, origin) || event.data.globalSlug !== slug) return
        const { data, locale } = event.data
        void mergeData({
          serverURL: origin, globalSlug: slug, locale, incomingData: data, initialData: previousData, depth: 1,
        }).then((next) => {
          if (!active) return
          if (!next || typeof next !== 'object' || 'errors' in next) throw new Error('Données d’aperçu indisponibles.')
          previousData = next
          setLive(next as T)
        }).catch((error) => console.error('Aperçu UNICA indisponible', error))
      }
      window.addEventListener('message', listener)
      ready({ serverURL: origin })
    })
    return () => {
      active = false
      if (listener) window.removeEventListener('message', listener)
    }
  }, [saved, slug])

  return live ?? saved
}
