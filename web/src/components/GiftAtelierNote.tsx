import { SiteLink } from './SiteLink'
import { ArrowNorthEast } from './Icons'

export function GiftAtelierNote() {
  return (
    <aside className="gift-atelier-note">
      <p>Offrez un moment de créativité.</p>
      <SiteLink className="text-link" href="/cartes-cadeaux/">
        Offrir une carte cadeau. <span aria-hidden="true"><ArrowNorthEast /></span>
      </SiteLink>
    </aside>
  )
}
