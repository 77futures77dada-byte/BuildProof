// «Было / стало» side by side: node docs/design-field/compare.mjs <after-dir>
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const sharp = createRequire(import.meta.url)('sharp')
const here = fileURLToPath(new URL('.', import.meta.url))
const after = process.argv[2]
const PAIRS = ['w-home-et-360-light', 'w-home-ru-390-dark', 'w-report-empty-et-360-light', 'w-report-ready-ru-390-light', 'w-sending-slow-ru-390-light', 'w-sent-ru-390-light', 'w-offline-saved-ru-390-light', 'w-send-error-et-360-light', 'w-loading-ru-390-light',
  'c-photos-et-360-light', 'c-photos-ru-390-dark', 'c-photos-et-1440-light', 'c-nophotos-ru-390-light', 'c-empty-et-360-light', 'c-offline-ru-390-light', 'o-overview-et-360-light', 'o-overview-ru-390-dark', 'o-overview-ru-1440-light', 'o-overview-et-1440-dark']
mkdirSync(join(here, 'compare'), { recursive: true })
await Promise.all(PAIRS.map(async (name) => {
  const w = name.includes('1440') ? 1100 : 540
  const im = await Promise.all([join(here, 'before'), after].map((d) => sharp(join(d, `${name}.jpg`)).resize({ width: w }).toBuffer({ resolveWithObject: true })))
  const [gap, top] = [32, 64]
  const height = Math.max(...im.map((i) => i.info.height)) + top + gap
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2 + gap * 3}" height="${top}" font-family="Segoe UI, Arial" font-size="30" fill="#0B2A4A"><text x="${gap}" y="44">Было</text><text x="${w + gap * 2}" y="44">Стало</text></svg>`)
  await sharp({ create: { width: w * 2 + gap * 3, height, channels: 3, background: '#C9D3DE' } })
    .composite([{ input: label, left: 0, top: 0 }, ...im.map((i, k) => ({ input: i.data, left: gap + k * (w + gap), top }))])
    .jpeg({ quality: 78 }).toFile(join(here, 'compare', `${name}.jpg`))
}))
console.log(`compare: ${PAIRS.length} pairs`)
