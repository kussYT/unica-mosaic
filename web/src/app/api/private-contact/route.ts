import { privateContactConfig } from '@/lib/private-contact'
import { loadSocialLinks, unicaMailHtml } from '@/lib/mail-html'

const maxBodyBytes = 24_000
const windowMs = 60_000
const maxPerWindow = 5
const retryAfter = String(windowMs / 1000)

type Bucket = { start: number; count: number }
const buckets = new Map<string, Bucket>()

function pruneExpired(now: number) {
  const expired: string[] = []
  for (const [stored, bucket] of buckets) {
    if (now - bucket.start >= windowMs) expired.push(stored)
  }
  for (const stored of expired) buckets.delete(stored)
}

function consumePrivateContactAttempt(keys: string[], now = Date.now()): boolean {
  pruneExpired(now)
  if (keys.some((key) => (buckets.get(key)?.count ?? 0) >= maxPerWindow)) return false
  for (const key of keys) {
    const bucket = buckets.get(key)
    if (!bucket) buckets.set(key, { start: now, count: 1 })
    else bucket.count += 1
  }
  return true
}

function clientIp(request: Request): string {
  const real = request.headers.get('x-real-ip')?.trim() ?? ''
  if (real) return real.slice(0, 80)
  const hops = (request.headers.get('x-forwarded-for') ?? '').split(',').map((part) => part.trim()).filter(Boolean)
  return (hops.at(-1) ?? '').slice(0, 80)
}

function attemptKeys(ip: string, email: string): string[] {
  const keys: string[] = []
  if (ip) keys.push('ip:' + ip.toLowerCase())
  const normalized = email.trim().toLowerCase()
  if (normalized) keys.push('email:' + normalized)
  return keys
}

function rejectIfLimited(keys: string[]): Response | null {
  if (keys.length === 0 || consumePrivateContactAttempt(keys)) return null
  return Response.json({ error: 'Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': retryAfter } })
}

export async function POST(request: Request) {
  const config = privateContactConfig()
  if (!config) return Response.json({ error: 'Envoi indisponible.' }, { status: 503 })

  const ip = clientIp(request)
  const origin = process.env.CONTACT_PUBLIC_ORIGIN || new URL(request.url).origin
  if (request.headers.get('origin') !== origin || !request.headers.get('content-type')?.startsWith('application/json')) {
    return rejectIfLimited(attemptKeys(ip, '')) ?? Response.json({ error: 'Requête non autorisée.' }, { status: 403 })
  }

  const reader = request.body?.getReader()
  const decoder = new TextDecoder()
  let body = ''
  let size = 0
  if (!reader) return rejectIfLimited(attemptKeys(ip, '')) ?? Response.json({ error: 'Formulaire vide.' }, { status: 400 })
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBodyBytes) {
        await reader.cancel()
        return rejectIfLimited(attemptKeys(ip, '')) ?? Response.json({ error: 'Demande trop longue.' }, { status: 413 })
      }
      body += decoder.decode(value, { stream: true })
    }
    body += decoder.decode()
  } catch {
    return rejectIfLimited(attemptKeys(ip, '')) ?? Response.json({ error: 'Formulaire illisible.' }, { status: 400 })
  }

  let values: Record<string, unknown>
  try {
    const parsed = JSON.parse(body)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    values = parsed
  } catch {
    return rejectIfLimited(attemptKeys(ip, '')) ?? Response.json({ error: 'Formulaire illisible.' }, { status: 400 })
  }

  const read = (key: string) => typeof values[key] === 'string' ? values[key].trim() : ''
  const name = read('prenom')
  const email = read('email')
  const message = read('message')
  const date = read('date')
  const session = read('session').slice(0, 80)
  const sizeText = read('effectif')
  const place = read('lieu')
  const blocked = rejectIfLimited(attemptKeys(ip, email))
  if (blocked) return blocked
  if (
    read('website') || !name || name.length > 80 || email.length > 200 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    message.length < 10 || message.length > 4000 || place.length > 160 || session.length > 80 ||
    (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)) ||
    (sizeText && (!/^\d+$/.test(sizeText) || !Number.isSafeInteger(Number(sizeText)) || Number(sizeText) < 1))
  ) {
    return Response.json({ error: 'Vérifiez les informations de votre demande.' }, { status: 400 })
  }

  const text = [
    read('sujet') || 'Demande d’atelier privé',
    name,
    email,
    date && 'Date souhaitée : ' + date,
    session && 'Session souhaitée : ' + session,
    sizeText && 'Nombre de participants : ' + sizeText,
    place && 'Lieu envisagé : ' + place,
    message,
  ].filter(Boolean).join('\n\n')

  try {
    const social = await loadSocialLinks()
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json', 'User-Agent': 'unica-mosaic' },
      body: JSON.stringify({
        from: config.from, to: [config.to], reply_to: email,
        subject: 'UNICA — ' + (['Anniversaire', 'Team building', 'Événement', 'EVJF', 'Atelier privé', 'Cours de mosaïque'].includes(read('sujet')) ? read('sujet') : 'demande d’atelier privé'),
        text,
        html: unicaMailHtml({
          eyebrow: 'Pour Marie',
          title: read('sujet') || 'Nouvelle demande',
          intro: message,
          tone: 'plum',
          rows: [
            { label: 'Prénom', value: name },
            { label: 'E-mail', value: email },
            { label: 'Date', value: date },
            { label: 'Session', value: session },
            { label: 'Participants', value: sizeText },
            { label: 'Lieu', value: place },
          ],
          social,
        }),
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (result.ok) return Response.json({ sent: true })
  } catch {
    // The form keeps a downloadable draft when the provider is unavailable.
  }
  return Response.json({ error: 'L’envoi a échoué. Votre brouillon est disponible.' }, { status: 502 })
}
