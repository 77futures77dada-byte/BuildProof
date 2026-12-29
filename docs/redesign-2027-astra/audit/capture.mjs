// Run from the repository root against an isolated fixture build. See ../audit.md.
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { findChrome, installFixtures, SUPA } from '../../../scripts/lib/fixtures.mjs'
import { installLinksOwnerMocks } from '../../../scripts/lib/fixtures-links-owner.mjs'
import { installLinksPublicMocks, WORKER_TOKEN, CLIENT_TOKEN, CLIENT, STAGES } from '../../../scripts/lib/fixtures-links-public.mjs'

const local = 'http://127.0.0.1:5185'
const live = 'https://build-proof-three.vercel.app'
const paths = {
  landing: '/', login: '/login', owner: '/dashboard', overview: '/project/p1',
  review: '/review', settings: '/project/p1/settings', worker: '/w', client: '/c',
}
const pathFor = (name, lang) => name === 'landing' && lang === 'ru' ? '/ru' : paths[name]
const photoPath = n => fileURLToPath(new URL('../../../demo/sample-0' + n + '.jpg', import.meta.url))
const photos = [1, 2, 3, 4].map(n => readFileSync(photoPath(n)))
const asPhoto = (route, index) => route.fulfill({ contentType: 'image/jpeg', body: photos[index] })
const setTheme = (ctx, lang, theme) => ctx.addInitScript(([locale, scheme]) => {
  localStorage.setItem('buildproof.locale', locale)
  localStorage.setItem('bp-theme', scheme)
}, [lang, theme])

export async function setupBefore(ctx, name, lang, theme) {
  const as = ['owner', 'overview', 'review', 'settings'].includes(name) ? 'gc' : null
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url())
    return ['localhost', '127.0.0.1'].includes(url.hostname) && !url.pathname.startsWith('/api/')
      ? route.continue() : route.abort()
  })
  await installFixtures(ctx, { as, extended: true, locale: lang })
  if (as) await installLinksOwnerMocks(ctx)
  if (name === 'worker' || name === 'client') {
    await installLinksPublicMocks(ctx)
    const worker = name === 'worker'
    const sample = structuredClone(worker ? STAGES : CLIENT)
    if (lang === 'et') {
      sample.project_name = 'Eramu Viimsis'
      if (worker) sample.worker_name = 'Mart Sepp'
      sample.stages[2].name = worker
        ? 'Elekter — kilp, korruste juhtmestik ja maanduse kontroll'
        : 'Aknad ja uksed koos aknalaudade, palede ning vuukide tihendamisega'
    }
    if (!worker) sample.contractor_contact = {
      company_name: 'Tartu Ehitus OÜ', name: 'Andres Tamm', email: 'andres@example.test',
    }
    const token = worker ? WORKER_TOKEN : CLIENT_TOKEN
    await ctx.route(worker ? '**/api/worker-link-stages' : '**/api/client-view', route =>
      route.request().headers().authorization === 'Bearer ' + token
        ? route.fulfill({ json: sample }) : route.fallback())
    await ctx.route('**/fixture-photos/**', route =>
      asPhoto(route, route.request().url().includes('c-b') ? 1 : 0))
  }
  await ctx.route(SUPA + '/storage/v1/object/sign/**', route => {
    const match = route.request().url().match(/\/f([1-4])\.jpg/)
    return match && route.request().method() === 'GET' ? asPhoto(route, Number(match[1]) - 1) : route.fallback()
  })
  await setTheme(ctx, lang, theme)
  const token = name === 'worker' ? WORKER_TOKEN : name === 'client' ? CLIENT_TOKEN : null
  return pathFor(name, lang) + (token ? '#t=' + token : '')
}

async function capture(browser, { prod, name, lang, theme, width }) {
  const ctx = await browser.newContext({
    viewport: { width, height: width === 1440 ? 900 : 844 },
    hasTouch: width < 1000, colorScheme: theme, locale: lang === 'et' ? 'et-EE' : 'ru-RU',
    serviceWorkers: 'block', timezoneId: 'Europe/Tallinn',
  })
  const file = (label = name) => (prod ? 'prod-' : '') + [label, lang, theme, width].join('-')
  try {
    let path
    if (prod) {
      // Only public static resources and public routes. Never sign in or pass any token.
      await ctx.route('**/*', route => {
        const req = route.request()
        const url = new URL(req.url())
        return url.origin === live && req.method() === 'GET' && !url.pathname.startsWith('/api/')
          ? route.continue() : route.abort()
      })
      path = pathFor(name, lang)
      await setTheme(ctx, lang, theme)
    } else path = await setupBefore(ctx, name, lang, theme)
    const page = await ctx.newPage()
    page.setDefaultTimeout(15000)
    const save = async label => {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500)
      const buffer = await page.screenshot({ animations: 'disabled' })
      await sharp(buffer).webp({ quality: 90 }).toFile(fileURLToPath(new URL(file(label) + '.webp', import.meta.url)))
    }
    const res = await page.goto((prod ? live : local) + path, { waitUntil: 'networkidle', timeout: 40000 })
    if (!res?.ok()) throw Error('HTTP ' + res?.status())
    await page.waitForFunction(([locale, scheme]) => document.documentElement.lang === locale &&
      document.documentElement.dataset.theme === scheme && document.body.innerText.trim().length > 15, [lang, theme])
    if (!prod && name === 'worker') await page.waitForSelector('[data-link-stages]')
    if (!prod && name === 'client') await page.waitForSelector('[data-client-contact]')
    if (!prod && name === 'overview') await page.waitForSelector('[data-block="stages"]')
    await save()
    console.log(file(), new URL(page.url()).pathname, (await page.locator('body').innerText()).slice(0, 100).replaceAll('\n', ' '))
    if (!prod && name === 'review') {
      await page.locator('[data-settings-menu] > button').click()
      await save('theme')
      await page.keyboard.press('Escape')
      await page.waitForSelector('[data-settings-menu] > button[aria-expanded="false"]')
    }
    if (!prod && name === 'worker') {
      await page.locator('[data-link-stages] button').nth(1).click()
      await page.locator('[data-sheet="link-report"] input[capture]').setInputFiles(photoPath(1))
      await page.waitForSelector('[data-link-photos] img')
      await save('report')
    }
    if (!prod && name === 'landing') {
      await page.evaluate(() => window.scrollBy(0, innerHeight))
      await page.waitForSelector('#how', { state: 'attached' })
      await page.locator('#how').evaluate(el => el.scrollIntoView({ behavior: 'instant' }))
      await save('how')
    }
    if (!prod && name === 'owner' && width === 390) {
      await page.evaluate(() => window.scrollBy(0, innerHeight - 130))
      await save('list')
    }
  } finally { await ctx.close() }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const browser = await chromium.launch({ executablePath: await findChrome() })
  const jobs = []
  const prod = process.argv.includes('--live')
  const only = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  for (const width of [390, 1440, 360]) for (const lang of ['ru', 'et']) for (const theme of ['light', 'dark']) {
    for (const name of Object.keys(paths)) {
      if (only.length && !only.includes(name)) continue
      if (process.argv.includes('--desktop') && width !== 1440) continue
      if (width === 360 && name !== 'worker') continue
      if (prod && !['landing', 'login', 'worker', 'client'].includes(name)) continue
      jobs.push({ prod, name, lang, theme, width })
    }
  }
  try {
    await Promise.all(Array.from({ length: prod ? 2 : 3 }, async () => {
      while (jobs.length) {
        const job = jobs.shift()
        try { await capture(browser, job) }
        catch (error) { console.error(job, error); process.exitCode = 1 }
      }
    }))
  } finally { await browser.close() }
}
