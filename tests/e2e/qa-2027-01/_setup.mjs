// Shared setup for QA 2027-01 E2E tests (node:test + playwright-core).
// Needs a running fixture build (VITE_SUPABASE_URL=https://fixture.supabase.co) at QA_BASE.
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { chromium, devices } from 'playwright-core'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const lib = (f) => import(pathToFileURL(join(ROOT, 'scripts/lib', f)).href)
export const fx = await lib('fixtures.mjs')
export const pub = await lib('fixtures-links-public.mjs')
export const own = await lib('fixtures-links-owner.mjs')
export const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
export const { installFixtures, SUPA } = fx
export const { installLinksPublicMocks, WORKER_TOKEN, CLIENT_TOKEN } = pub
export const { installLinksOwnerMocks } = own

let browserP
export async function browser() {
  browserP ??= (async () => {
    const executablePath = await fx.findChrome()
    if (!executablePath) throw new Error('no Chrome; set CHROME_PATH')
    return chromium.launch({ executablePath })
  })()
  return browserP
}
export async function closeBrowser() { if (browserP) await (await browserP).close(); browserP = null }

export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  pixel7: { ...devices['Pixel 7'] },
}

/** New context with fixtures. opts: device, locale, as, extended, links (public mocks opts), owner (owner mocks opts), setup(ctx). */
export async function open({ device = 'desktop', locale = 'et', as = null, extended = false, links, owner, setup } = {}) {
  const b = await browser()
  const ctx = await b.newContext({ ...DEVICES[device], locale: locale === 'et' ? 'et-EE' : locale === 'ru' ? 'ru-RU' : 'en-US' })
  const me = await installFixtures(ctx, { as, extended, locale })
  if (links) await installLinksPublicMocks(ctx, links)
  let store
  if (owner) store = await installLinksOwnerMocks(ctx, owner)
  if (setup) await setup(ctx)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  return { ctx, page, errors, store, me, close: () => ctx.close() }
}

export async function go(page, path, { wait = 'networkidle' } = {}) {
  await page.goto(BASE + path, { waitUntil: wait, timeout: 30000 })
  return page
}
export const text = (page) => page.evaluate(() => document.body.innerText)
export const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
export const pathOf = (page) => new URL(page.url()).pathname

/** Run fn with a fresh page; always closes the context. */
export async function withPage(opts, fn) {
  const s = await open(opts)
  try { return await fn(s) } finally { await s.close() }
}

// ---------- helpers ----------
import { readFileSync } from 'node:fs'
const LOC = {}
/** Translation of an i18n key from src/i18n/locales (so tests survive copy edits). */
export function tr(locale, key, vars = {}) {
  LOC[locale] ??= JSON.parse(readFileSync(join(ROOT, 'src/i18n/locales', `${locale}.json`), 'utf8'))
  let v = key.split('.').reduce((o, k) => o?.[k], LOC[locale])
  if (typeof v !== 'string') throw new Error(`no i18n key ${locale}:${key}`)
  for (const [k, x] of Object.entries(vars)) v = v.replaceAll(`{{${k}}}`, String(x))
  return v
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Delay every Supabase REST call by ms (loading state). Register AFTER installFixtures: Playwright runs the last route first. */
export async function delaySupabase(ctx, ms = 3000) {
  await ctx.route(`${SUPA}/rest/v1/**`, async (route) => { await sleep(ms); await route.fallback() })
}
/** Make matching requests fail: mode 500 | 'abort'. */
export async function failRoute(ctx, pattern, mode = 500, body = { message: 'boom' }) {
  await ctx.route(pattern, (route) => (mode === 'abort' ? route.abort('failed') : route.fulfill({ status: mode, contentType: 'application/json', body: JSON.stringify(body) })))
}
/** Scroll through the whole page so Reveal sections render. */
export async function scrollAll(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < h; y += 700) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(50) }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
}
/** Elements (visible) sticking out of the viewport horizontally and not clipped. */
export const wideThings = (page) => page.evaluate(() => {
  const vw = window.innerWidth
  return [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > vw + 1 && getComputedStyle(e).position !== 'fixed' })
    .filter((e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible' && p !== document.body && p !== document.documentElement) return false } return true })
    .slice(0, 5).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)} right=${Math.round(e.getBoundingClientRect().right)}`)
})
export const LONG = 'Ы'.repeat(0) + 'Pikknimelinemajaehituskompleksitööderakendusobjekt'.repeat(3) // 150 chars, no spaces

/** Replace rows of a REST table for GET requests: fn(rows, me) -> rows. Uses the (Russian) base TABLES, so only for layout/state tests. */
export async function patchRest(session, table, fn) {
  await session.ctx.route(`${SUPA}/rest/v1/${table}**`, (route) => {
    const req = route.request()
    if (req.method() !== 'GET') return route.fallback()
    const url = new URL(req.url())
    const rows = fn(fx.query(table, url.searchParams, session.me, fx.TABLES), session.me)
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    if (single) return rows.length ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows[0]) }) : route.fulfill({ status: 406, contentType: 'application/json', body: '{"code":"PGRST116"}' })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
  })
}
export const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
