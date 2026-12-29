import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'

const key = process.argv[2]
const source = 'node_modules/.cache/astra/' + key + '.png'
await mkdir('public/astra', { recursive: true })
for (const width of key === 'house' ? [720, 1440] : [80, 160]) {
  const dst = 'public/astra/' + key + (width === 720 ? '-sm' : width === 160 ? '@2x' : '') + '.webp'
  const { data, info } = await sharp(source).resize(width).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  // Keep the plane invisible at the edges without fading the solid building.
  const ease = n => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t) }
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x) + 3
      if (data[i] < 185) {
        const u = Math.min(x, width - x - 1) / width
        const v = Math.min(y, info.height - y - 1) / info.height
        data[i] = Math.round(Math.max(0, data[i] - 3) * .68 * ease(u * 7) * ease(v * 7))
      }
    }
  }
  const img = await sharp(data, { raw: info }).webp({ quality: 91, effort: 6 }).toBuffer()
  if (img.length > (key === 'house' ? 300000 : 25000)) throw Error('Over budget ' + dst)
  await writeFile(dst, img)
  console.log(dst, img.length, 'bytes')
}
