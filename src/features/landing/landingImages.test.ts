// Every landing image that shows text exists in every language (the hero
// screenshots once showed Russian UI on the ET and EN pages).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LANGUAGE_NEUTRAL_IMAGES, SHOT_LOCALES, SHOT_THEMES, SHOT_VIEWS, shotSize, shotSrc, type ShotView } from './shots'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const publicDir = join(root, 'public')
// the UI languages = the locale files (importing src/i18n needs a DOM)
const LOCALES = readdirSync(join(root, 'src/i18n/locales')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const VIEWS = Object.keys(SHOT_VIEWS) as ShotView[]
const localized = SHOT_LOCALES.flatMap((l) => VIEWS.flatMap((v) => SHOT_THEMES.map((t) => shotSrc(v, l, t))))

/** Pixel size from a WebP header (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(file: string): { width: number; height: number } {
  const b = readFileSync(file)
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') throw new Error(`${file}: not a WebP`)
  const chunk = b.toString('ascii', 12, 16)
  if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) }
  if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
  const bits = b.readUInt32LE(21) // VP8L
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(p)
    return /\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
  })
}

describe('landing images per language', () => {
  it('has screenshots for every supported language', () => {
    expect([...SHOT_LOCALES].sort()).toEqual([...LOCALES].sort())
  })

  it('has every screenshot file on disk (language × view × theme)', () => {
    const missing = localized.filter((src) => !existsSync(join(publicDir, src)))
    expect(missing).toEqual([])
  })

  it('declares the real pixel size of every screenshot (width/height attributes keep the layout still)', () => {
    const wrong = SHOT_LOCALES.flatMap((l) => VIEWS.flatMap((v) => SHOT_THEMES.flatMap((t) => {
      const src = shotSrc(v, l, t)
      const real = webpSize(join(publicDir, src))
      const declared = shotSize(v, l)
      return real.width === declared.width && real.height === declared.height ? [] : [`${src}: ${real.width}×${real.height}, declared ${declared.width}×${declared.height}`]
    })))
    expect(wrong).toEqual([])
  })

  it('falls back to the Estonian screenshot for an unknown language', () => {
    expect(shotSrc('desktop', 'de', 'light')).toBe('/landing/voru-overview-desktop-et-light.webp')
  })

  it('has no file in public/landing that is neither localized nor declared language-neutral', () => {
    const known = new Set([...localized, ...LANGUAGE_NEUTRAL_IMAGES])
    const stray = readdirSync(join(publicDir, 'landing')).map((f) => `/landing/${f}`).filter((f) => !known.has(f))
    expect(stray).toEqual([])
  })

  it('references public/landing images in src only through shots.ts or as declared language-neutral', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(join(root, 'src'))) {
      for (const [path] of readFileSync(file, 'utf8').matchAll(/\/landing\/[\w.-]+\.(?:webp|avif|png|jpe?g|svg|gif)/g)) {
        if (!LANGUAGE_NEUTRAL_IMAGES.includes(path)) offenders.push(`${relative(root, file)}: ${path}`)
      }
    }
    expect(offenders).toEqual([])
    for (const path of LANGUAGE_NEUTRAL_IMAGES) expect(existsSync(join(publicDir, path)), path).toBe(true)
  })
})
