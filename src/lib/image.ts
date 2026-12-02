import i18n from '../i18n'
/** Client-side image downscale + re-encode before upload. */

export const PHOTO_MAX_EDGE = 1600
export const PHOTO_QUALITY = 0.8

/**
 * The file itself is not a usable image (not an image, or the phone cannot
 * decode it). Retaking the photo helps; any other failure (canvas, memory,
 * encoder) is the phone's and the original can still be kept.
 */
export class ImageFileError extends Error {
  constructor(message: string) { super(message); this.name = 'ImageFileError' }
}

export interface ResizedImage {
  blob: Blob
  width: number
  height: number
}

/**
 * Downscale so the longest edge is at most {@link PHOTO_MAX_EDGE}px and
 * re-encode as JPEG at {@link PHOTO_QUALITY}. Smaller images are not upscaled
 * but are still re-encoded (normalises format, drops EXIF).
 *
 * Throws if the file is not a decodable image.
 */
export async function resizeImageToJpeg(
  file: Blob,
  maxEdge = PHOTO_MAX_EDGE,
  quality = PHOTO_QUALITY,
): Promise<ResizedImage> {
  // An empty type (some Android cameras) is tried: the decoder decides.
  if (file.type && !file.type.startsWith('image/')) {
    throw new ImageFileError(i18n.t('image.notImage'))
  }

  const source = await loadImage(file)
  const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width
  const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height

  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH))
  const width = Math.max(1, Math.round(srcW * scale))
  const height = Math.max(1, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(i18n.t('image.canvasUnavailable'))
  ctx.drawImage(source, 0, 0, width, height)
  if ('close' in source) source.close()

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality)
  })
  if (!blob) throw new Error(i18n.t('image.compressFailed'))

  return { blob, width, height }
}

async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Safari < 17 and some formats: fall back to <img>.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new ImageFileError(i18n.t('image.openFailed')))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
