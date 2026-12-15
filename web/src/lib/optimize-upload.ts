import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import type { CollectionBeforeOperationHook } from 'payload'

/** Taille maximale d’une photo avant conversion. Les vidéos restent à 30 Mo. */
export const IMAGE_MAX_BYTES = 50 * 1024 * 1024
/** Marge pour le reste du formulaire multipart, au-dessus du fichier de 50 Mo. */
export const IMAGE_REQUEST_LIMIT_BYTES = 52 * 1024 * 1024
export const IMAGE_MAX_EDGE = 2560
const WEBP_QUALITY = 85

sharp.concurrency(2)

let tail: Promise<void> = Promise.resolve()

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task)
  tail = run.then(() => undefined, () => undefined)
  return run
}

class ImagePrepareError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, cause ? { cause } : undefined)
    this.name = 'ImagePrepareError'
  }
}

const french = (message: string, cause?: unknown): never => {
  throw new ImagePrepareError(message, cause)
}

const extension = (name: string) => {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/)
  return match?.[1] || ''
}

export function shouldOptimizeUpload(mimetype: string, name: string): boolean {
  const mime = mimetype.toLowerCase()
  const ext = extension(name)
  if (mime.startsWith('video/')) return false
  if (mime === 'image/svg+xml' || ext === 'svg') return false
  if (mime === 'image/gif' || ext === 'gif') return false
  if (mime.startsWith('image/')) return true
  return ext === 'heic' || ext === 'heif'
}

function isHeic(mimetype: string, name: string) {
  const mime = mimetype.toLowerCase()
  const ext = extension(name)
  return mime === 'image/heic' || mime === 'image/heif' || mime === 'image/heic-sequence' || mime === 'image/heif-sequence' || ext === 'heic' || ext === 'heif'
}

function webpName(name: string) {
  const base = name.replace(/\.[^.]+$/, '').trim()
  return `${base || 'photo'}.webp`
}

async function heifToPng(input: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), 'unica-heif-'))
  const source = path.join(dir, 'source.heic')
  const target = path.join(dir, 'decoded.png')
  try {
    await writeFile(source, input)
    await new Promise<void>((resolve, reject) => {
      const child = spawn('heif-convert', ['--quiet', source, target], { stdio: ['ignore', 'ignore', 'pipe'] })
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        reject(new Error('heif-convert timeout'))
      }, 120_000)
      child.on('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve()
        else reject(new Error(`heif-convert ${code}`))
      })
    })
    return await readFile(target)
  } catch (error) {
    const missing = error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT'
    if (missing) {
      return french('Les photos HEIC de l’iPhone ne peuvent pas être lues sur ce serveur.', error)
    }
    return french('Cette photo HEIC n’a pas pu être lue. Réessayez, ou enregistrez-la en JPEG depuis l’iPhone.', error)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function toWebp(source: Buffer, name: string) {
  try {
    const data = await sharp(source, { failOn: 'error', limitInputPixels: 80_000_000, sequentialRead: true })
      .rotate()
      .resize({ width: IMAGE_MAX_EDGE, height: IMAGE_MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY, alphaQuality: 100, effort: 4 })
      .toBuffer()
    return { data, name: webpName(name) }
  } catch (error) {
    const text = error instanceof Error ? error.message : ''
    if (/pixel limit/i.test(text)) {
      return french('Cette photo contient trop de pixels pour être préparée.', error)
    }
    if (/HEVC|heif|bad seek|unsupported image format/i.test(text)) {
      return french('Cette photo n’a pas pu être lue. Utilisez un JPEG, un PNG, un WebP ou un HEIC.', error)
    }
    return french('Cette image n’a pas pu être préparée. Utilisez une photo JPEG, PNG, WebP ou HEIC.', error)
  }
}

export async function optimizeImageBuffer(input: Buffer, hint: { mimetype?: string; name?: string }) {
  const mimetype = hint.mimetype || ''
  const name = hint.name || 'photo'
  if (isHeic(mimetype, name)) {
    const png = await heifToPng(input)
    return toWebp(png, name)
  }
  try {
    return await toWebp(input, name)
  } catch (error) {
    const text = error instanceof Error ? error.message : ''
    if (!/HEIC|HEIF|pas pu être lue/i.test(text)) throw error
    const png = await heifToPng(input)
    return toWebp(png, name)
  }
}

async function fileBytes(file: { data?: Uint8Array | null; tempFilePath?: string | null }) {
  if (file.data && file.data.length > 0) return Buffer.from(file.data)
  if (file.tempFilePath) return readFile(file.tempFilePath)
  return null
}

export const optimizeIncomingMedia = (async (args: {
  operation: string
  req: {
    file?: { data?: Buffer; mimetype?: string; name?: string; size?: number; tempFilePath?: string }
    files?: { file?: unknown }
    payload: { logger: { error: (value: unknown) => void } }
  }
}) => {
  // Payload remplace les arguments de l’opération par la valeur renvoyée. Ne rien renvoyer : la requête est déjà modifiée.
  if (args.operation !== 'create' && args.operation !== 'update') return
  const file = args.req.file
  if (!file) return
  const mimetype = file.mimetype || ''
  const name = file.name || ''
  if (!shouldOptimizeUpload(mimetype, name)) return

  const size = file.size || file.data?.length || 0
  if (size > IMAGE_MAX_BYTES) {
    const mo = Math.ceil(size / (1024 * 1024))
    throw new Error(`Cette photo fait ${mo} Mo. La taille maximale avant optimisation est de 50 Mo.`)
  }

  const bytes = await fileBytes(file)
  if (!bytes) return

  try {
    const optimized = await enqueue(() => optimizeImageBuffer(bytes, { mimetype, name }))
    const next = {
      ...file,
      data: optimized.data,
      mimetype: 'image/webp',
      name: optimized.name,
      size: optimized.data.length,
      tempFilePath: undefined,
    }
    args.req.file = next
    const files = args.req.files as { file?: unknown } | undefined
    if (files && files.file && !Array.isArray(files.file)) files.file = next
  } catch (error) {
    const message = error instanceof ImagePrepareError
      ? error.message
      : 'Cette image n’a pas pu être préparée. Utilisez une photo JPEG, PNG, WebP ou HEIC.'
    args.req.payload.logger.error({ err: error, msg: 'Échec de l’optimisation photo' })
    throw new Error(message)
  }
}) as unknown as CollectionBeforeOperationHook
