'use client'

import Link from 'next/link'
import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from 'react'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode }

const GiftPreviewQuery = createContext(false)

/** Vrai seulement quand le serveur a reconnu l’aperçu local. Jamais en production. */
export function GiftPreviewQueryProvider({ preserve, children }: { preserve: boolean; children: ReactNode }) {
  return <GiftPreviewQuery.Provider value={preserve}>{children}</GiftPreviewQuery.Provider>
}

function isAppRoute(href: string) {
  if (!href.startsWith('/') || href.startsWith('//')) return false
  return !/^\/(images|media|brand|api)\//.test(href)
}

/** Garde `?cadeaux=1` sur les liens internes le temps de l’aperçu local. */
export function withGiftPreviewQuery(href: string, preserve: boolean) {
  if (!preserve || !isAppRoute(href)) return href
  const hashAt = href.indexOf('#')
  const hash = hashAt >= 0 ? href.slice(hashAt) : ''
  const before = hashAt >= 0 ? href.slice(0, hashAt) : href
  const queryAt = before.indexOf('?')
  const path = queryAt >= 0 ? before.slice(0, queryAt) : before
  const params = new URLSearchParams(queryAt >= 0 ? before.slice(queryAt + 1) : '')
  params.set('cadeaux', '1')
  return `${path}?${params.toString()}${hash}`
}

/** Lien interne : la navigation Next conserve la barre et le pied de page. */
export function SiteLink({ href = '', ...props }: Props) {
  const preserve = useContext(GiftPreviewQuery)
  const target = withGiftPreviewQuery(href, preserve)
  if (!isAppRoute(target)) return <a href={target} {...props} />
  return <Link href={target} {...props} />
}
