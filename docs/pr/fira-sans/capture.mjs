// Before / after screenshots for the Fira Sans PR (docs/pr/fira-sans.md):
// the owner's object overview and the worker's link page, 360 and 1280 px wide,
// in ET, EN and RU — docs/pr/fira-sans/<prefix>-<view>-<lang>-<width>.webp.
//
// The overview runs on the demo object «Võru, Jüri 8» (scripts/lib/fixtures-demo-voru.mjs:
// user data in the screenshot's language); the worker page on the link fixtures
// (scripts/lib/fixtures-links-public.mjs). Full page, so the whole layout is seen.
//
//   VITE_SUPABASE_URL=https://fixture.supabase.co VITE_SUPABASE_ANON_KEY=fixture \
//     ALLOW_PLACEHOLDERS=1 npx vite build --outDir <tmp>/dist
//   npx vite preview --outDir <tmp>/dist --port 4341
//   node docs/pr/fira-sans/capture.mjs http://localhost:4341 after
//
// Needs `playwright-core` and a local Chrome (CHROME_PATH or the usual install paths).
// A fresh browser context per shot: a full-page screenshot on a touch page breaks
// the pointer media query of the next load on that page.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findChrome } from '../../../scripts/lib/fixtures.mjs'
import { DEMO_LANGS, installDemoFixtures } from '../../../scripts/lib/fixtures-demo-voru.mjs'
import { installLinksPublicMocks, WORKER_TOKEN } from '../../../scripts/lib/fixtures-links-public.mjs'

const base = (process.argv[2] ?? 'http://localhost:4341').replace(/\/$/, '')
const prefix = process.argv[3] ?? 'after'
const outDir = fileURLToPath(new URL('.', import.meta.url))
const browser = await chromium.launch({ executablePath: (await findChrome()) ?? undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const BROWSER_LOCALE = { et: 'et-EE', en: 'en-GB', ru: 'ru-RU' }
const errors = []

const VIEWS = [
  // name, path, fixture user (null: signed out, link page)
  ['overview', '/project/p1', 'gc'],
  ['worker', `/w#t=${WORKER_TOKEN}`, null],
]

/** PNG → WebP through a canvas in the same browser (no extra tools). */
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

for (const [view, path, as] of VIEWS) for (const lang of DEMO_LANGS) for (const width of [360, 1280]) {
  const shot = `${prefix}-${view}-${lang}-${width}`
  const touch = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce', locale: BROWSER_LOCALE[lang] })
  await installDemoFixtures(ctx, { as, lang })
  await installLinksPublicMocks(ctx)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${shot}: ${e.message}`))
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.reload({ waitUntil: 'networkidle' }) // second paint with the cached fonts
  await page.waitForTimeout(1500) // 3D chunk + first frame
  const htmlLang = await page.evaluate(() => document.documentElement.lang)
  if (!htmlLang.startsWith(lang)) errors.push(`${shot}: page language is «${htmlLang}»`)
  const webp = await toWebp(await page.screenshot({ fullPage: true }), 0.8)
  writeFileSync(`${outDir}${shot}.webp`, webp)
  console.log(`${shot}.webp ${Math.round(webp.length / 1024)} KB`)
  await ctx.close()
}

console.log(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`)
await browser.close()
if (errors.length) process.exit(1)
