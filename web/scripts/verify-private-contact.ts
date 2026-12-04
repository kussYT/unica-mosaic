import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// Next handles the server-only marker in its bundler. This test runs in plain Node.
registerHooks({
  resolve: (specifier, context, next) => specifier === 'server-only' ? { url: 'data:text/javascript,export{}', shortCircuit: true } : next(specifier, context),
})

process.env.CONTACT_PUBLIC_ORIGIN = 'http://localhost:3000'
process.env.RESEND_API_KEY = 'test-only'
process.env.CONTACT_FROM_EMAIL = 'atelier@example.test'
process.env.CONTACT_TO_EMAIL = 'marie@example.test'

const { POST } = await import('../src/app/api/private-contact/route.ts')
const origin = process.env.CONTACT_PUBLIC_ORIGIN
const valid = { prenom: 'Test UNICA', email: 'client@example.test', message: 'Atelier de groupe de démonstration.', date: '2028-02-29', effectif: '8', lieu: 'Lieu de test' }
let providerCalls = 0
let accept = false
let failFetch = false
let expectedReply = valid.email
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  if (failFetch) throw new Error('réseau coupé')
  providerCalls++
  assert.equal(input, 'https://api.resend.com/emails')
  assert.equal(init?.method, 'POST')
  const payload = JSON.parse(String(init?.body))
  assert.deepEqual(payload.to, ['marie@example.test'])
  assert.equal(payload.from, 'atelier@example.test')
  assert.equal(payload.subject, 'UNICA — demande d’atelier privé')
  assert.equal(payload.reply_to, expectedReply)
  assert.match(payload.text, /Nombre de participants : 8/)
  return new Response(null, { status: accept ? 200 : 503 })
}

let solo = 0
const submit = (
  data: Record<string, unknown>,
  { requestOrigin = origin, ip, forwarded }: { requestOrigin?: string; ip?: string; forwarded?: string } = {},
) => {
  expectedReply = typeof data.email === 'string' ? data.email.trim() : ''
  const headers: Record<string, string> = { origin: requestOrigin, 'content-type': 'application/json' }
  if (forwarded) headers['x-forwarded-for'] = forwarded
  else headers['x-real-ip'] = ip ?? `203.0.113.${++solo}`
  return POST(new Request(origin + '/api/private-contact/', {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  }))
}

const person = (email: string, extra: Record<string, unknown> = {}) => ({ ...valid, email, ...extra })

try {
  assert.equal((await submit(person('origine@example.test'), { requestOrigin: 'https://example.test' })).status, 403)
  assert.equal((await submit(person('miel@example.test', { website: 'spam' }))).status, 400)
  assert.equal((await submit(person('date@example.test', { date: '2027-02-29' }))).status, 400)
  assert.equal((await submit(person('effectif@example.test', { effectif: '1.5' }))).status, 400)
  assert.equal((await submit(person('pas-un-email'))).status, 400)
  assert.equal((await submit(person('long@example.test', { message: 'x'.repeat(25_000) }))).status, 413)
  assert.equal(providerCalls, 0)

  const rejected = await submit(person('echec@example.test'), { ip: '198.51.100.1' })
  assert.equal(rejected.status, 502)
  const rejectedBody = await rejected.json()
  assert.notEqual(rejectedBody.sent, true)
  assert.equal(rejectedBody.error, 'L’envoi a échoué. Votre brouillon est disponible.')
  assert.equal(providerCalls, 1)

  accept = true
  const sent = await submit(person('ok@example.test'), { ip: '198.51.100.2' })
  assert.equal(sent.status, 200)
  assert.deepEqual(await sent.json(), { sent: true })

  const emailA = 'quota@example.test'
  const ipA = '198.51.100.20'
  for (let i = 0; i < 5; i++) {
    const response = await submit(person(emailA), { ip: ipA })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { sent: true })
  }
  const beforeLimit = providerCalls
  const limited = await submit(person(emailA), { ip: ipA })
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
  assert.equal((await limited.json()).error, 'Réessayez dans une minute.')
  assert.equal(providerCalls, beforeLimit)

  const other = await submit(person('autre@example.test'), { ip: '198.51.100.21' })
  assert.equal(other.status, 200)
  assert.deepEqual(await other.json(), { sent: true })

  assert.equal((await submit(person(emailA), { ip: '198.51.100.22' })).status, 429)
  assert.equal((await submit(person('nouvelle@example.test'), { ip: ipA })).status, 429)
  assert.equal(providerCalls, beforeLimit + 1)

  const beforeInvalid = providerCalls
  const badEmail = 'invalide@example.test'
  const badIp = '198.51.100.30'
  for (let i = 0; i < 5; i++) {
    assert.equal((await submit(person(badEmail, { message: 'court' }), { ip: badIp })).status, 400)
  }
  const invalidLimited = await submit(person(badEmail), { ip: badIp })
  assert.equal(invalidLimited.status, 429)
  assert.equal(invalidLimited.headers.get('retry-after'), '60')
  assert.equal((await invalidLimited.json()).error, 'Réessayez dans une minute.')
  assert.equal(providerCalls, beforeInvalid)

  const mixedIp = '198.51.100.40'
  for (let i = 0; i < 5; i++) {
    assert.equal((await submit(person('Quota.User@Example.TEST'), { ip: mixedIp })).status, 200)
  }
  assert.equal((await submit(person('quota.user@example.test'), { ip: '198.51.100.41' })).status, 429)

  for (let i = 0; i < 5; i++) {
    assert.equal((await submit(person(`relais-${i}@example.test`), { forwarded: '203.0.113.9, 198.51.100.50' })).status, 200)
  }
  const forwardedLimited = await submit(person('apres-relais@example.test'), { forwarded: '198.51.100.77, 198.51.100.50' })
  assert.equal(forwardedLimited.status, 429)
  assert.equal((await forwardedLimited.json()).error, 'Réessayez dans une minute.')

  failFetch = true
  const dropped = await submit(person('panne@example.test'), { ip: '198.51.100.60' })
  assert.equal(dropped.status, 502)
  assert.notEqual((await dropped.json()).sent, true)
  failFetch = false

  const callsBeforeConfig = providerCalls
  delete process.env.RESEND_API_KEY
  assert.equal((await submit(person('sans-config@example.test'), { ip: '198.51.100.70' })).status, 503)
  assert.equal(providerCalls, callsBeforeConfig)
  console.log('Atelier privé : validation, limites par clé, acceptation simulée et repli vérifiés.')
} finally {
  globalThis.fetch = realFetch
}
