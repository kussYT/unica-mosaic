import type { EditorialImage } from '@/data/editorial-content'
import { appliedCover } from '@/lib/cover-style'
import { homePaths } from '@/data/site'
import { ArrowRight } from './Icons'
import { SiteLink } from './SiteLink'

const blush = '#FD9EEB'
const pink = '#F00087'
const yellow = '#FFE14D'
const plum = '#59003D'
const kidsField = '#FD9EEB'

const cards = {
  "realisations": {
    "field": "M26 6 L150 6 L166 22 L182 42 L192 64 L180 88 L162 110 L146 130 L134 146 L26 146 C12 146 8 136 8 122 L8 30 C8 14 14 6 26 6Z",
    "photo": "M155 6 L306 6 C320 6 324 16 324 30 L324 122 C324 136 318 146 304 146 L139 146 L151 130 L167 110 L185 88 L197 64 L187 42 L171 22Z",
    "tile": "M132 118 L158 112 L166 130 L156 154 L134 158 L122 136Z",
    "fill": plum,
    "tileFill": blush,
    "image": "boutique",
    "box": {
      "x": 70,
      "y": -90,
      "width": 300,
      "height": 400
    }
  },
  "ateliers": {
    "field": "M26 8 L142 8 L156 26 L170 48 L180 72 L170 96 L154 116 L140 134 L128 146 L26 146 C12 146 8 136 8 122 L8 32 C8 16 14 8 26 8Z",
    "photo": "M147 8 L306 8 C320 8 324 18 324 32 L324 122 C324 136 318 146 304 146 L133 146 L145 134 L159 116 L175 96 L185 72 L175 48 L161 26Z",
    "tile": "M124 120 L150 112 L160 130 L152 154 L132 158 L114 138Z",
    "fill": pink,
    "tileFill": yellow,
    "image": "atelier-mains",
    "box": {
      "x": 80,
      "y": -40,
      "width": 280,
      "height": 420
    }
  },
  "kids": {
    "field": "M26 6 L146 6 L164 24 L180 44 L190 66 L176 90 L158 112 L142 132 L130 146 L26 146 C12 146 8 136 8 122 L8 30 C8 14 14 6 26 6Z",
    "photo": "M151 6 L306 6 C320 6 324 16 324 30 L324 122 C324 136 318 146 304 146 L135 146 L147 132 L163 112 L181 90 L195 66 L185 44 L169 24Z",
    "tile": "M128 118 L156 110 L166 128 L156 152 L136 156 L118 134Z",
    "fill": kidsField,
    "tileFill": yellow,
    "image": "pixel-kids",
    "box": {
      "x": 90,
      "y": -110,
      "width": 270,
      "height": 405
    }
  }
} as const

function croppedSvg(photo: EditorialImage, x: number, y: number, width: number, height: number) {
  const sourceWidth = photo.width || width
  const sourceHeight = photo.height || height
  const scale = Math.max(width / sourceWidth, height / sourceHeight) * (photo.zoom ?? 1)
  const drawnWidth = sourceWidth * scale
  const drawnHeight = sourceHeight * scale
  return {
    x: x + (width - drawnWidth) * ((photo.x ?? 50) / 100),
    y: y + (height - drawnHeight) * ((photo.y ?? 50) / 100),
    width: drawnWidth,
    height: drawnHeight,
  }
}

export function HomePaths({ cardsContent }: { cardsContent: { title: string; photo?: EditorialImage }[] }) {
  return (
    <section className="home-paths wrap" aria-label="Entrer dans l’univers UNICA">
      <div className="path-grid">
        {homePaths.map((card, index) => {
          const shape = cards[card.tone as keyof typeof cards]
          const { photo, title } = cardsContent[index]
          const framed = photo && appliedCover(photo) ? croppedSvg(photo, 130, 6, 194, 140) : null
          const firstSpace = title.indexOf(' ')
          return (
            <SiteLink className={`path-card path-${card.tone}`} href={card.href} key={card.href}>
              <svg viewBox="0 0 332 164" aria-hidden="true">
                <path d={shape.field} fill={shape.fill} />
                <defs>
                  <clipPath id={`clip-${card.tone}`}>
                    <path d={shape.photo} />
                  </clipPath>
                </defs>
                <image href={photo?.url ?? `/images/${card.image}-960.webp`}
                  x={framed?.x ?? (photo ? 130 : shape.box.x)} y={framed?.y ?? (photo ? 6 : shape.box.y)}
                  width={framed?.width ?? (photo ? 194 : shape.box.width)} height={framed?.height ?? (photo ? 140 : shape.box.height)}
                  preserveAspectRatio={framed ? 'none' : 'xMidYMid slice'} clipPath={`url(#clip-${card.tone})`} />
                <path className="path-decoration" d={shape.tile} fill={shape.tileFill} />
              </svg>
              <span className="path-copy">
                <span className="path-title">
                  {card.tone === 'realisations' && firstSpace > 0 ? (
                    <>
                      {title.slice(0, firstSpace)}
                      <br />
                      {title.slice(firstSpace + 1)}
                    </>
                  ) : (
                    title
                  )}
                </span>
                <span className="path-arrow" aria-hidden="true"><ArrowRight /></span>
              </span>
              <span className="sr-only">{photo?.alt ?? card.alt}</span>
            </SiteLink>
          )
        })}
      </div>
    </section>
  )
}
