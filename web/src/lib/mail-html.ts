import { defaultSocial, safeSocialUrl } from './social'

const tones: Record<string, { bg: string }> = {
  pink: { bg: '#F00087' },
  blush: { bg: '#FD9EEB' },
  plum: { bg: '#59003D' },
  cream: { bg: '#FFE14D' },
  sky: { bg: '#8ED0E8' },
  azure: { bg: '#2F6FED' },
  navy: { bg: '#163A5F' },
  mint: { bg: '#B7E4C7' },
  leaf: { bg: '#2D6A4F' },
  forest: { bg: '#1B4332' },
  peach: { bg: '#FFC4A3' },
  orange: { bg: '#F27D16' },
  terracotta: { bg: '#C65D3B' },
}

const toneBg = (tone: string) => tones[tone]?.bg ?? tones.plum.bg

const site = 'https://unica-mosaic.com'

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const tesserae = ['#F00087', '#FFE14D', '#59003D', '#FD9EEB', '#F4E2DA']

export type MailRow = { label: string; value: string; emphasis?: boolean }

export async function loadSocialLinks() {
  try {
    const { getPayload } = await import('payload')
    const { default: config } = await import('@payload-config')
    const payload = await getPayload({ config })
    const nav = await payload.findGlobal({ slug: 'navigation', overrideAccess: true }) as {
      instagram?: string | null
      facebook?: string | null
    }
    return {
      instagram: nav.instagram == null ? defaultSocial.instagram : safeSocialUrl(nav.instagram),
      facebook: nav.facebook == null ? defaultSocial.facebook : safeSocialUrl(nav.facebook),
    }
  } catch {
    return { ...defaultSocial }
  }
}

function socialRow(social?: { instagram?: string | null; facebook?: string | null }) {
  const links = social
    ? [
        [safeSocialUrl(social.instagram), 'social-instagram.png', 'Instagram'],
        [safeSocialUrl(social.facebook), 'social-facebook.png', 'Facebook'],
      ]
    : [
        [defaultSocial.instagram, 'social-instagram.png', 'Instagram'],
        [defaultSocial.facebook, 'social-facebook.png', 'Facebook'],
      ]
  const cells = links
    .filter(([href]) => href)
    .map(([href, file, label]) => `<td style="padding:0 8px 0 0;"><a href="${escapeHtml(href)}" style="text-decoration:none;"><img src="${site}/images/${file}" width="22" height="22" alt="${label}" style="display:block;width:22px;height:22px;border:0;"></a></td>`)
    .join('')
  if (!cells) return ''
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 2px;"><tr>${cells}</tr></table>`
}

export function unicaMailHtml(input: {
  eyebrow: string
  title: string
  intro: string
  rows: MailRow[]
  tone?: string
  note?: string
  signature?: string
  social?: { instagram?: string | null; facebook?: string | null }
  /** Visuel déjà hébergé ou image intégrée (cid:). */
  figure?: { src: string; alt: string }
  /** Message personnel, hors du tableau. */
  quote?: string
  action?: { href: string; label: string }
}) {
  const tone = toneBg(input.tone || 'plum')
  const tiles = tesserae
    .map((color) => `<td width="14" height="14" bgcolor="${color}" style="width:14px;height:14px;background:${color};font-size:0;line-height:0;">&nbsp;</td><td width="8" style="width:8px;font-size:0;line-height:0;">&nbsp;</td>`)
    .join('')
  const paragraphs = input.intro
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.45;color:#59003D;">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`)
    .join('')
  const rows = input.rows
    .filter((row) => row.value.trim())
    .map((row) => {
      const labelSize = row.emphasis ? '13px' : '12px'
      const valueSize = row.emphasis ? '22px' : '16px'
      const valueFont = row.emphasis ? "Georgia,'Times New Roman',serif" : 'Arial,Helvetica,sans-serif'
      const pad = row.emphasis ? '14px 12px' : '10px 12px 10px 0'
      const valuePad = row.emphasis ? '14px 12px' : '10px 0'
      const rowBg = row.emphasis ? ' bgcolor="#F4E2DA" style="background:#F4E2DA;"' : ''
      return `<tr${rowBg}>
      <td style="padding:${pad};font-family:Arial,Helvetica,sans-serif;font-size:${labelSize};line-height:1.4;letter-spacing:0.04em;text-transform:uppercase;color:#59003D;vertical-align:middle;width:38%;">${escapeHtml(row.label)}</td>
      <td style="padding:${valuePad};font-family:${valueFont};font-size:${valueSize};line-height:1.3;color:#59003D;font-weight:bold;vertical-align:${row.emphasis ? 'middle' : 'top'};">${escapeHtml(row.value)}</td>
    </tr>`
    })
    .join('')
  const note = input.note
    ? `<p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#59003D;">${escapeHtml(input.note)}</p>`
    : ''
  const signature = input.signature
    ? `<p style="margin:22px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.45;color:#59003D;">${escapeHtml(input.signature).replace(/\n/g, '<br>')}</p>`
    : ''
  const figure = input.figure
    ? `<img src="${escapeHtml(input.figure.src)}" width="512" alt="${escapeHtml(input.figure.alt)}" style="display:block;width:100%;max-width:512px;height:auto;border:0;margin:0 0 18px;">`
    : ''
  const quote = input.quote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;"><tr><td bgcolor="#F4E2DA" style="background:#F4E2DA;padding:14px 16px;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.45;color:#59003D;">${escapeHtml(input.quote)}</td></tr></table>`
    : ''
  const action = input.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 4px;"><tr><td bgcolor="#59003D" style="background:#59003D;"><a href="${escapeHtml(input.action.href)}" style="display:inline-block;padding:12px 18px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.2;font-weight:bold;color:#F4E2DA;text-decoration:none;">${escapeHtml(input.action.label)}</a></td></tr></table>`
    : ''

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4E2DA;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F4E2DA" style="background:#F4E2DA;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
      <tr><td style="padding:0 8px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>${tiles}</tr></table>
      </td></tr>
      <tr><td bgcolor="#FCF4F1" style="background:#FCF4F1;border:1px solid #E7D3CB;padding:28px 24px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="54" valign="middle" style="padding-right:12px;">
            <img src="${site}/images/pictogramme-unica.png" width="48" height="48" alt="UNICA" style="display:block;width:48px;height:48px;border:0;">
          </td>
          <td valign="middle" style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1;color:#59003D;letter-spacing:0.12em;">UNICA</td>
        </tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 18px;"><tr>
          <td height="8" bgcolor="${tone}" style="height:8px;background:${tone};font-size:0;line-height:0;">&nbsp;</td>
        </tr></table>
        <p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#59003D;">${escapeHtml(input.eyebrow)}</p>
        <h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.05;font-weight:normal;color:#59003D;">${escapeHtml(input.title)}</h1>
        ${paragraphs}
        ${figure}
        ${quote}
        ${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;border-top:1px solid #E7D3CB;">${rows}</table>` : ''}
        ${note}
        ${action}
        ${signature}
      </td></tr>
      <tr><td style="padding:18px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#59003D;">
        <strong>UNICA</strong><br>
        L’art de recoller les morceaux<br>
        <a href="${site}/" style="color:#59003D;">unica-mosaic.com</a><br>
        <a href="${site}/ateliers/" style="color:#59003D;">Les ateliers</a>
        &nbsp;·&nbsp;
        <a href="${site}/cours-de-mosaique/" style="color:#59003D;">Les cours</a>
        &nbsp;·&nbsp;
        <a href="${site}/contact/" style="color:#59003D;">Contact</a>
        ${socialRow(input.social)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`
}
