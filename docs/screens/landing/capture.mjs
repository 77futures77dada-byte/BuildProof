// Landing screenshots of the demo object «Выру, Юри 8» (public/landing/*.webp).
//
// The real app on fixture data (scripts/lib/fixtures-demo-voru.mjs): owner
// overview on a desktop, the worker's «Сегодня» on a phone, light and dark.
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
import { installDemoFixtures } from '../../../scripts/lib/fixtures-demo-voru.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ? pathToFileURL(process.env.PLAYWRIGHT_CORE).href : 'playwright-core')
const base = process.argv[2] ?? 'http://localhost:4331'
const outDir = fileURLToPath(new URL('../../../public/landing/', import.meta.url))
const browser = await chromium.launch({ executablePath: (await findChrome()) ?? undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []

const SHOTS = [
  // name, path, user, viewport, device scale
  ['voru-overview-desktop', '/project/p1', 'gc', { width: 1440, height: 900 }, 1],
  ['voru-today-phone', '/project/p1/today', 'w1', { width: 390, height: 844 }, 2],
]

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

for (const [name, path, as, viewport, scale] of SHOTS) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: scheme, reducedMotion: 'reduce', locale: 'ru-RU' })
    await installDemoFixtures(ctx, { as })
    // the app picks its own default theme per role; pin it to the scheme of this shot
    await ctx.addInitScript((pref) => { try { localStorage.setItem('bp-theme', pref) } catch {} }, scheme)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
    await page.goto(`${base}${path}`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.reload() // fonts use font-display: optional — the second paint has them
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1500) // 3D chunk + first frame
    const webp = await toWebp(await page.screenshot(), 0.8)
    const file = `${outDir}${name}-${scheme}.webp`
    writeFileSync(file, webp)
    console.log(`${name}-${scheme}.webp ${Math.round(webp.length / 1024)} KB`)
    await ctx.close()
  }
}

console.log(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`)
await browser.close()
