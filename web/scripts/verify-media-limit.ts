import { videoUploadError, VIDEO_MAX_BYTES } from '../src/lib/media-limits.ts'

const failures: string[] = []
const check = (condition: boolean, message: string) => {
  if (!condition) failures.push(message)
}

const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109])
check(videoUploadError({ mimetype: 'image/jpeg', size: VIDEO_MAX_BYTES + 1, data: mp4 }) === null, 'Une photo n’est pas limitée comme une vidéo')
check(videoUploadError({ mimetype: 'video/mp4', size: 1024, data: mp4 }) === null, 'Un petit MP4 est accepté')
check(
  videoUploadError({ mimetype: 'video/mp4', size: VIDEO_MAX_BYTES + 1, data: mp4 })?.includes('30 Mo') === true,
  'Une vidéo au-dessus de 30 Mo est refusée avec la limite',
)
check(
  videoUploadError({ mimetype: 'video/webm', size: 1024, data: mp4 })?.includes('MP4') === true,
  'Un autre format vidéo est refusé',
)
check(
  videoUploadError({ mimetype: 'video/mp4', size: 1024, data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) })?.includes('pas un MP4') === true,
  'Un fichier renommé en MP4 est refusé',
)

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('Limite vidéo : 30 Mo, MP4 réel, photos inchangées.')
