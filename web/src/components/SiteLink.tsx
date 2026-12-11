import Link from 'next/link'
import type { AnchorHTMLAttributes, ReactNode } from 'react'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode }

function isAppRoute(href: string) {
  if (!href.startsWith('/') || href.startsWith('//')) return false
  return !/^\/(images|media|brand|api)\//.test(href)
}

/** Lien interne : la navigation Next conserve la barre et le pied de page. */
export function SiteLink({ href = '', ...props }: Props) {
  if (!isAppRoute(href)) return <a href={href} {...props} />
  return <Link href={href} {...props} />
}
