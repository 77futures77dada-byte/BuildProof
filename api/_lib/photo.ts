import sharp from 'sharp'

const formats: Record<string, 'jpeg' | 'png' | 'webp'> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }

/** Decode pixels and re-encode, so MIME headers and magic bytes alone cannot authorize an upload. */
export async function sanitizePhoto(data: Buffer, mime: string) {
  const format = formats[mime]
  if (!format) throw new Error('invalid_photo')
  const image = sharp(data, { limitInputPixels: 24_000_000, failOn: 'warning' })
  const meta = await image.metadata()
  if (meta.format !== format || (meta.pages ?? 1) !== 1) throw new Error('invalid_photo')
  // Default output strips metadata. Re-encoding also discards trailing non-image payloads.
  const bytes = await image.rotate().toFormat(format).toBuffer()
  if (bytes.length > 2 * 1024 * 1024) throw new Error('photo_size_or_type_invalid')
  return bytes
}
