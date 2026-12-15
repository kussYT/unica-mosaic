import { SiteLink } from './SiteLink'

export function GiftHomeHighlight() {
  return (
    <section className="section wrap gift-home" aria-label="Cartes cadeaux">
      <p className="eyebrow"><span className="gift-tile" aria-hidden="true" />Cartes cadeaux</p>
      <h2>Offrir <em>un moment</em></h2>
      <div className="gift-home-visuals">
        <img src="/media/carte-cadeau-kids.webp" alt="Visuel officiel de la carte cadeau Kids" width={1241} height={591} />
        <img src="/media/carte-cadeau-adultes.webp" alt="Visuel officiel de la carte cadeau Adultes" width={1241} height={591} />
      </div>
      <SiteLink className="button" href="/cartes-cadeaux/">Choisir une carte</SiteLink>
    </section>
  )
}
