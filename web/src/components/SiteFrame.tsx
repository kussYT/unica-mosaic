'use client'

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'

import { useEditorial } from './LiveEditorial'
import type { EditorialData } from '@/data/editorial-content'
import { ArrowNorthEast } from './Icons'
import { SocialIcons, safeSocialUrl } from './SocialIcons'
import { SiteLink } from './SiteLink'
import { usePathname } from 'next/navigation'

const nav = [
  { href: '/realisations/', key: 'creations' },
  { href: '/ateliers/', key: 'workshops' },
  { href: '/privatisation/', label: 'Privatisation' },
  { href: '/boutique/', key: 'shop', pending: 'shop' },
  { href: '/#studio', key: 'studio' },
] as const

const defaultNavigation: EditorialData = {}

function normalize(pathname: string) {
  if (!pathname || pathname === '/') return '/'
  return pathname.endsWith('/') ? pathname : `${pathname}/`
}

export function SiteFrame({ children, savedNavigation = defaultNavigation, pending = { shop: false, lessons: false }, giftCards = false }: {
  children: ReactNode
  savedNavigation?: EditorialData
  pending?: { shop: boolean; lessons: boolean }
  giftCards?: boolean
}) {
  const labels = useEditorial('navigation', savedNavigation)
  const pathname = normalize(usePathname() || '/')
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [offset, setOffset] = useState(false)
  const year = new Date().getFullYear()

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('is-home', pathname === '/')
    setOpen(false)
    setHidden(false)
    setOffset(false)
  }, [pathname])

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const delta = y - last
      last = y
      if (open || y < 48 || Math.abs(delta) > 80) {
        setHidden(false)
        setOffset(y > 48)
        return
      }
      if (delta > 8) setHidden(true)
      else if (delta < -8) setHidden(false)
      setOffset(y > 48)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [open, pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        document.querySelector<HTMLButtonElement>('.menu-toggle')?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <header className={`site-header${giftCards ? ' site-header--gifts' : ''}${hidden ? ' is-hidden' : ''}${offset ? ' is-offset' : ''}`} data-preview-section="navigation-0">
        <SiteLink className="brand" href="/" aria-label="UNICA — Accueil">
          <img src="/images/logo-unica-h.svg" alt="UNICA, créations mosaïques" width="770" height="225" />
        </SiteLink>
        <button
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="navigation"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setOpen((value) => !value)}
        >
          <span></span>
          <span></span>
        </button>
        <nav id="navigation" className={open ? 'is-open' : undefined} aria-label="Navigation principale">
          {nav.map((link) => (
            <SiteLink
              key={link.href}
              href={link.href}
              aria-current={link.href !== '/#studio' && pathname.startsWith(link.href) ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {'label' in link ? link.label : labels.text(link.key)}
              {'pending' in link && pending[link.pending] ? <span className="nav-soon">bientôt</span> : null}
            </SiteLink>
          ))}
          <SiteLink href="/cours-de-mosaique/" aria-current={pathname.startsWith('/cours-de-mosaique/') ? 'page' : undefined} onClick={() => setOpen(false)}>
            Cours{pending.lessons ? <span className="nav-soon">bientôt</span> : null}
          </SiteLink>
          {giftCards ? (
            <SiteLink href="/cartes-cadeaux/" aria-current={pathname.startsWith('/cartes-cadeaux/') ? 'page' : undefined} onClick={() => setOpen(false)}>
              Cartes cadeaux
            </SiteLink>
          ) : null}
          <SiteLink className="button button-small" href="/contact/" onClick={() => setOpen(false)}>
            {labels.text('contact')} <span aria-hidden="true"><ArrowNorthEast /></span>
          </SiteLink>
        </nav>
      </header>
      <main id="contenu">{children}</main>
      <footer className="site-footer" data-preview-section="navigation-1">
        <div className="footer-top">
          <SiteLink className="footer-brand" href="/" aria-label="UNICA — Accueil">
            <img src="/images/logo-unica-h.svg" width="770" height="225" alt="UNICA" />
          </SiteLink>
          <p>
            {labels.text('footerTitle')}
            <br />
            <em>{labels.text('footerAccent')}</em>
          </p>
          <SiteLink className="text-link" href="/contact/">
            {labels.text('footerContact')} <span aria-hidden="true"><ArrowNorthEast /></span>
          </SiteLink>
        </div>
        <div className="footer-bottom">
          <span>© {year} UNICA · Créations mosaïques</span>
          <nav aria-label="Navigation de pied de page">
            <SiteLink href="/realisations/">Créations</SiteLink>
            <SiteLink href="/ateliers/">Ateliers</SiteLink>
            <SiteLink href="/cours-de-mosaique/">Cours{pending.lessons ? <span className="nav-soon">bientôt</span> : null}</SiteLink>
            {giftCards ? <SiteLink href="/cartes-cadeaux/">Cartes cadeaux</SiteLink> : null}
            <SiteLink href="/contact/">Contact</SiteLink>
          </nav>
          <SocialIcons instagram={safeSocialUrl(labels.text('instagram'))} facebook={safeSocialUrl(labels.text('facebook'))} />
          <span>{labels.text('footerSignature')}</span>
        </div>
      </footer>
    </>
  )
}
