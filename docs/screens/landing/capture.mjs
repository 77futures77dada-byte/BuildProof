// Landing screenshots of the demo object «Tartu, Vaksali 12» / «Тарту, Вокзали 12»
// (public/landing/*.webp).
//
// The real app on fixture data (scripts/lib/fixtures-demo-voru.mjs): owner
// overview uses the matching seeded owner identity (demo-et / demo-en / demo-ru);
// the worker phone screen uses a locale-matched link-role fixture. UI and data
// stay in the same language, in light and dark:
// public/landing/<view>-<lang>-<theme>.webp, 3 × 2 × 2 files.
// The landing picks the file by its language (src/features/landing/shots.ts).
// Saved as compressed WebP (encoded by Chrome itself, no extra tools).
//
//   VITE_SUPABASE_URL=https://fixture.supabase.co VITE_SUPABASE_ANON_KEY=fixture \
//     ALLOW_PLACEHOLDERS=1 npx vite build --outDir <tmp>/dist-landing
//   npx vite preview --outDir <tmp>/dist-landing --port 4331
//   PLAYWRIGHT_CORE=<path to playwright-core/index.mjs> node docs/screens/landing/capture.mjs http://localhost:4331
//
// Needs `playwright-core` (not a project dependency) and a local Chrome.
// WebGL for the 3D model comes from SwiftShader; motion is reduced so the
// model stands still at its default angle.
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { findChrome } from '../../../scripts/lib/fixtures.mjs'
import { DEMO_LANGS, installDemoFixtures } from '../../../scripts/lib/fixtures-demo-voru.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ? pathToFileURL(process.env.PLAYWRIGHT_CORE).href : 'playwright-core')
const base = process.argv[2] ?? 'http://localhost:4331'
const outDir = fileURLToPath(new URL('../../../public/landing/', import.meta.url))
const browser = await chromium.launch({ executablePath: (await findChrome()) ?? undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []
const BROWSER_LOCALE = { et: 'et-EE', en: 'en-GB', ru: 'ru-RU' }

const SHOTS = [
  // name, path, user, viewport, device scale, crop
  ['voru-overview-desktop', '/project/p1', 'gc', { width: 1440, height: 900 }, 1, null],
  // the phone screen is cut on block edges, never through a line of text: from the object's
  // title block down to the end of the progress block (the landing shows the file whole)
  ['voru-today-phone', '/project/p1/today', 'w1', { width: 390, height: 844 }, 2, { from: '[data-stamp]', to: '[role="progressbar"]' }],
]

/** Page area from the top of `from` to the bottom of the section holding `to`, with a margin below. */
async function cropArea(page, { from, to }) {
  return page.evaluate(([f, t]) => {
    const top = document.querySelector(f)?.getBoundingClientRect().top
    const block = document.querySelector(t)?.closest('section') ?? document.querySelector(t)
    const bottom = block?.getBoundingClientRect().bottom
    if (top == null || bottom == null) return null
    return { x: 0, y: Math.max(0, Math.floor(top)), width: document.documentElement.clientWidth, height: Math.ceil(bottom - top) + 16 }
  }, [from, to])
}

/** PNG → WebP through a canvas in the same browser. */
async function toWebp(png, quality) {
  const page = await browser.newPage()
  const data = await page.evaluate(async ([src, q]) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    canvas.getContext('2d').drawImage(img, 0, 0)
    return canvas.toDataURL('image/webp', q)
  }, [`data:image/png;base64,${png.toString('base64')}`, quality])
  await page.close()
  return Buffer.from(data.split(',')[1], 'base64')
}

for (const lang of DEMO_LANGS) for (const [name, path, as, viewport, scale, crop] of SHOTS) {
  for (const scheme of ['light', 'dark']) {
    const shot = `${name}-${lang}-${scheme}`
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: scheme, reducedMotion: 'reduce', locale: BROWSER_LOCALE[lang] })
    await installDemoFixtures(ctx, { as, lang })
    // the app picks its own default theme per role; pin it to the scheme of this shot
    await ctx.addInitScript((pref) => { try { localStorage.setItem('bp-theme', pref) } catch {} }, scheme)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${shot}: ${e.message}`))
    await page.goto(`${base}${path}`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.reload() // fonts use font-display: optional — the second paint has them
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500) // 3D chunk + first frame
    // one language per screenshot: the page is in `lang`, and ET / EN show no Cyrillic at all
    const { htmlLang, text } = await page.evaluate(() => ({ htmlLang: document.documentElement.lang, text: document.body.innerText }))
    if (!htmlLang.startsWith(lang)) errors.push(`${shot}: page language is «${htmlLang}»`)
    const cyr = lang === 'ru' ? null : text.match(/\S*\p{Script=Cyrillic}\S*/u)
    if (cyr) errors.push(`${shot}: Cyrillic on the screen: «${cyr[0]}»`)
    const clip = crop ? await cropArea(page, crop) : null
    if (crop && !clip) errors.push(`${shot}: crop blocks not found`)
    const webp = await toWebp(await page.screenshot(clip ? { clip } : {}), 0.8)
    if (clip) console.log(`${shot}: ${clip.width}×${clip.height} CSS px`)
    writeFileSync(`${outDir}${shot}.webp`, webp)
    const account = as === 'gc' ? `demo-${lang}@demo.buildproof.test` : 'localized worker-link fixture'
    console.log(`${shot}.webp ${Math.round(webp.length / 1024)} KB (${account})`)
    await ctx.close()
  }
}

console.log(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`)
await browser.close()
if (errors.length) process.exit(1)
