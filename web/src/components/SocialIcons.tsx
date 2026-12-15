import type { ReactElement } from 'react'

import { safeSocialUrl } from '@/lib/social'

export { safeSocialUrl }

export function SocialIcons({ instagram, facebook }: { instagram?: string; facebook?: string }) {
  const links = [
    instagram ? { href: instagram, label: 'Instagram', icon: <InstagramIcon /> } : null,
    facebook ? { href: facebook, label: 'Facebook', icon: <FacebookIcon /> } : null,
  ].filter((item): item is { href: string; label: string; icon: ReactElement } => Boolean(item))
  if (!links.length) return null
  return (
    <nav className="social-links" aria-label="Réseaux sociaux">
      {links.map((link) => (
        <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${link.label}, nouvel onglet`}>
          {link.icon}
        </a>
      ))}
    </nav>
  )
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="17.2" cy="6.8" r="1.05" fill="currentColor" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M14.2 8.2h2.3V5.4h-2.3c-2.3 0-3.7 1.4-3.7 3.7V11H8.2v2.8h2.3V21h3V13.8h2.4l.5-2.8h-2.9v-1.2c0-.8.4-1.6 1.7-1.6z" />
    </svg>
  )
}
