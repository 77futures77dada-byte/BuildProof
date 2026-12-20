import { ImageFileError, resizeImageToJpeg } from '../../lib/image'

/** Worker-link submit limits (docs/contracts/worker-links.md). */
export const MAX_PHOTOS = 5
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024
/**
 * The API allows 3 MiB total, but base64 of 3 MiB is 4.19 MB and the Vercel
 * request body limit is 4.5 MB; keep a margin for JSON (critic r1 4.5).
 */
export const MAX_TOTAL_BYTES = Math.floor(2.8 * 1024 * 1024)

/** Compression steps, tried in order until every photo and the total fit. */
export const COMPRESS_STEPS: readonly { edge: number; quality: number }[] = [
  { edge: 1600, quality: 0.8 },
  { edge: 1280, quality: 0.72 },
  { edge: 1024, quality: 0.65 },
  { edge: 800, quality: 0.6 },
  { edge: 640, quality: 0.5 },
]

export function fitsLimits(sizes: number[]): boolean {
  return sizes.length >= 1 && sizes.length <= MAX_PHOTOS
    && sizes.every((s) => s > 0 && s <= MAX_PHOTO_BYTES)
    && sizes.reduce((a, b) => a + b, 0) <= MAX_TOTAL_BYTES
}

export class PhotosTooLargeError extends Error {
  constructor() { super('photos_too_large'); this.name = 'PhotosTooLargeError' }
}

/**
 * Compress the originals to JPEG, stepping down until the set fits 2 MiB each
 * and 3 MiB total. Throws PhotosTooLargeError if even the last step does not fit.
 */
export async function compressPhotos(
  files: Blob[],
  // Static import: the page must compress photos with no network (persona audit 5.1; a lazy chunk cannot load offline).
  resize: (f: Blob, edge: number, quality: number) => Promise<Blob> = async (f, e, q) => (await resizeImageToJpeg(f, e, q)).blob,
  /** «Готовим фото N из M» (1-based), called before each photo. */
  onProgress?: (n: number, total: number) => void,
): Promise<Blob[]> {
  for (const step of COMPRESS_STEPS) {
    const out: Blob[] = []
    for (const [i, f] of files.entries()) {
      onProgress?.(i + 1, files.length)
      out.push(await resize(f, step.edge, step.quality))
    }
    if (fitsLimits(out.map((b) => b.size))) return out
  }
  throw new PhotosTooLargeError()
}

/**
 * Photos for a draft. Compressed when the phone can; if compression fails for a
 * reason other than the file itself (canvas, memory), the originals are kept so
 * the report is not lost (`raw: true`, compressed again before sending).
 * Throws ImageFileError (the file is not a usable image: retake) and
 * PhotosTooLargeError (even the smallest step is too big: remove one).
 */
export async function preparePhotos(
  files: Blob[],
  resize?: (f: Blob, edge: number, quality: number) => Promise<Blob>,
  onProgress?: (n: number, total: number) => void,
): Promise<{ blobs: Blob[]; raw: boolean }> {
  try {
    return { blobs: await compressPhotos(files, resize, onProgress), raw: false }
  } catch (err) {
    if (err instanceof ImageFileError || err instanceof PhotosTooLargeError) throw err
    return { blobs: files, raw: true }
  }
}

/**
 * Whether the phone can open the file as a picture. Checked when it is chosen,
 * so a PDF or a broken file is refused at once with a clear message instead of
 * a broken thumbnail and an error only after «Saada» (QA 2027-01 R1-40).
 * Without createImageBitmap the answer is «yes» (compression still checks later).
 */
export async function canDecode(file: Blob): Promise<boolean> {
  if (typeof createImageBitmap !== 'function') return true
  try {
    const bitmap = await createImageBitmap(file)
    bitmap.close()
    return true
  } catch {
    return false
  }
}
