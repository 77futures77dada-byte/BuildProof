// Landing screenshots of the demo object «Tartu, Vaksali 12» / «Тарту, Вокзали 12»
// (public/landing/*.webp).
//
// The real app on fixture data (scripts/lib/fixtures-demo-voru.mjs), signed in
// as the matching seeded owner identity (demo-et / demo-en / demo-ru): the
// project list with «Needs attention» and the project overview on a desktop,
// the project header with its state card on a phone. UI and data stay in the
// same language, in light and dark:
// public/landing/<view>-<lang>-<theme>.webp, 3 views × 3 languages × 2 themes.
// Each file stays under its view's byte budget (the WebP quality steps down).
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
  // name, path, viewport, device scale, touch, crop selector, budget bytes
  ['voru-overview-desktop', '/project/p1', { width: 1440, height: 1450 }, 1, false, '[data-block=model]', 69_000],
  // the list is cut on a block edge, never through a line of text: from the top of the page
  // to the end of the second section («Needs attention», then the running projects)
  ['voru-list-desktop', '/dashboard', { width: 1440, height: 1200 }, 1, false, 'main section:nth-of-type(2)', 69_000],
  // the phone: project header, tabs and the state card with its main action
  ['voru-project-phone', '/project/p1', { width: 390, height: 980 }, 1.25, true, '[data-block=state]', 28_000],
]

/** Page area from the top of the page to the bottom of the selected block, with a margin below. */
async function cropArea(page, selector) {
  return page.evaluate((target) => {
    const bottom = document.querySelector(target)?.getBoundingClientRect().bottom
    if (bottom == null) return null
    return { x: 0, y: 0, width: document.documentElement.clientWidth, height: target === '[data-block=state]' ? Math.ceil(bottom / 4) * 4 + 20 : Math.ceil(bottom) + 24 }
  }, selector)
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

/** The highest WebP quality that fits the byte budget. */
async function fitWebp(png, budget) {
  for (let q = 0.85; q >= 0.4; q -= 0.05) {
    const webp = await toWebp(png, q)
    if (webp.length <= budget) return { webp, q }
  }
  return { webp: null, q: 0 }
}

for (const lang of DEMO_LANGS) for (const [name, path, viewport, scale, touch, crop, budget] of SHOTS) {
  for (const scheme of ['light', 'dark']) {
    const shot = `${name}-${lang}-${scheme}`
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, colorScheme: scheme, reducedMotion: 'reduce', locale: BROWSER_LOCALE[lang] })
    await installDemoFixtures(ctx, { as: 'gc', lang })
    // the app picks its own default theme per role; pin it to the scheme of this shot
    await ctx.addInitScript((pref) => { try { localStorage.setItem('bp-theme', pref) } catch {} }, scheme)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${shot}: ${e.message}`))
    await page.goto(`${base}${path}`)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.reload() // fonts use font-display: optional — the second paint has them
    await page.waitForLoadState('networkidle')
    if (name === 'voru-overview-desktop') await page.locator('[data-block=model] canvas').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500) // first rendered frame
    const clip = crop == null ? null : await cropArea(page, crop)
    if (crop != null && !clip) errors.push(`${shot}: crop section not found`)
    // one language per screenshot, no test data: checked on the text inside the shot
    const { htmlLang, text } = await page.evaluate((c) => {
      const bottom = c ? c.y + c.height : innerHeight
      const seen = [...document.body.querySelectorAll('*')].filter((e) => !e.children.length && e.getBoundingClientRect().top < bottom)
      return { htmlLang: document.documentElement.lang, text: seen.map((e) => e.textContent).join(' ') }
    }, clip)
    if (!htmlLang.startsWith(lang)) errors.push(`${shot}: page language is «${htmlLang}»`)
    const cyr = lang === 'ru' ? null : text.match(/\S*\p{Script=Cyrillic}\S*/u)
    if (cyr) errors.push(`${shot}: Cyrillic on the screen: «${cyr[0]}»`)
    const testWord = text.match(/\S*(test|тест|fixture|lorem)\S*/iu)
    if (testWord) errors.push(`${shot}: test word on the screen: «${testWord[0]}»`)
    const { webp, q } = await fitWebp(await page.screenshot(clip ? { clip } : {}), budget)
    if (!webp) { errors.push(`${shot}: does not fit ${budget} bytes`); await ctx.close(); continue }
    writeFileSync(`${outDir}${shot}.webp`, webp)
    const size = clip ? `${Math.round(clip.width * scale)}×${clip.height * scale}` : `${viewport.width * scale}×${viewport.height * scale}`
    console.log(`${shot}.webp ${size} px, ${webp.length} B, quality ${q.toFixed(2)} (demo-${lang}@demo.buildproof.test)`)
    await ctx.close()
  }
}

console.log(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`)
await browser.close()
if (errors.length) process.exit(1)
