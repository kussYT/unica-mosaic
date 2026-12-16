import { SiteLink } from './SiteLink'

export function GiftHomeHighlight() {
  return (
    <section className="gift-home section" aria-label="Cartes cadeaux">
      <div className="wrap gift-home-panel">
        <div className="gift-home-copy">
          <p className="eyebrow"><span className="gift-tile" aria-hidden="true" />Cartes cadeaux</p>
          <h2>Offrez un moment de créativité.</h2>
          <p>
            Un atelier déjà au catalogue, ou un montant lorsqu’il est proposé. Le visuel Kids ou Adultes accompagne le mot que vous écrivez.
          </p>
          <SiteLink className="button" href="/cartes-cadeaux/">Offrir une carte cadeau.</SiteLink>
        </div>
        <div className="gift-home-visuals">
          <img className="gift-card-kids" src="/media/carte-cadeau-kids.webp" alt="Visuel officiel de la carte cadeau Kids" width={1241} height={591} />
          <img className="gift-card-adults" src="/media/carte-cadeau-adultes.webp" alt="Visuel officiel de la carte cadeau Adultes" width={1241} height={591} />
          <span className="gift-tessera gift-tessera-a" aria-hidden="true" />
          <span className="gift-tessera gift-tessera-b" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
