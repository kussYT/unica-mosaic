'use client'

import { useNav } from '@payloadcms/ui'
import { useCallback, useEffect, useRef, useState } from 'react'

export function DashboardMenu() {
  const { navOpen, navRef, setNavOpen } = useNav()
  const [requested, setRequested] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const open = requested && navOpen

  const close = useCallback(() => {
    setRequested(false)
    setNavOpen(false)
    trigger.current?.focus()
  }, [setNavOpen])

  useEffect(() => {
    if (!open) return
    const navigation = navRef.current
    navigation?.querySelector<HTMLAnchorElement>('.unica-dashboard-nav')?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const closeOnLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      if (event.target instanceof Element && event.target.closest('a[href]')) close()
    }
    document.addEventListener('keydown', closeOnEscape)
    navigation?.addEventListener('click', closeOnLink)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      navigation?.removeEventListener('click', closeOnLink)
    }
  }, [close, navRef, open])

  return (
    <>
      <button ref={trigger} className="marie-menu-trigger" type="button" aria-expanded={open}
        onClick={() => {
          if (open) close()
          else {
            setRequested(true)
            setNavOpen(true)
          }
        }}>
        <span className="marie-menu-icon" aria-hidden="true" />
        {open ? 'Fermer le menu' : 'Menu'}
      </button>
      {open && <div className="marie-menu-backdrop" aria-hidden="true" onClick={close} />}
    </>
  )
}
