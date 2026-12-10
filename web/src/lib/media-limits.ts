export const VIDEO_MAX_BYTES = 30 * 1024 * 1024

const mp4 = (data: Uint8Array | undefined) => {
  if (!data || data.length < 12) return false
  return String.fromCharCode(data[4], data[5], data[6], data[7]) === 'ftyp'
}

/** Refuse une vidéo trop lourde ou qui n’est pas un MP4 réel. Les images ne sont pas concernées. */
export function videoUploadError(file: { mimetype?: string | null; size?: number | null; data?: Uint8Array | null }): string | null {
  const mime = file.mimetype || ''
  if (!mime.startsWith('video/')) return null
  const size = file.size || file.data?.length || 0
  if (size > VIDEO_MAX_BYTES) {
    const mo = Math.ceil(size / (1024 * 1024))
    return `Cette vidéo fait ${mo} Mo. La taille maximale est de 30 Mo. Compressez-la en MP4 avant de la déposer.`
  }
  if (mime !== 'video/mp4') {
    return 'Le format accepté pour une vidéo est le MP4. Les autres formats sont refusés.'
  }
  if (file.data && !mp4(file.data)) {
    return 'Ce fichier n’est pas un MP4 valide, même s’il porte cette extension.'
  }
  return null
}
