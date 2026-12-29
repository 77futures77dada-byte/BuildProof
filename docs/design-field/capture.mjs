// Field-design screenshots: the same scenes before and after (docs/design-field/README.md).
//
//   node docs/design-field/capture.mjs <base-url> <out-dir> [--only <substring>]
//   node docs/design-field/capture.mjs <base-url> --open [et|ru|en]     (three live windows: /w, /c, the overview)
//
// <base-url> serves a fixture build (VITE_SUPABASE_URL=https://fixture.supabase.co). Nothing leaves
// the machine: /api and Supabase are answered from scripts/lib/fixtures*.mjs, photos come from demo/.
// Prints touches, text sizes and target sizes per scene, so «before» and «after» compare by number.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findChrome } from '../../scripts/lib/fixtures.mjs'
import { installDemoFixtures } from '../../scripts/lib/fixtures-demo-voru.mjs'
import { CLIENT, CLIENT_TOKEN, REPORTS, STAGES, WORKER_TOKEN, installLinksPublicMocks } from '../../scripts/lib/fixtures-links-public.mjs'

const LOOK = process.argv.includes('--open')
const [base, out] = process.argv.slice(2)
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : ''
if (!base || !out) { console.error('usage: capture.mjs <base-url> <out-dir> [--only <substring>]'); process.exit(1) }
if (!LOOK) mkdirSync(out, { recursive: true })
const root = fileURLToPath(new URL('../..', import.meta.url))
const photo = (n) => join(root, `demo/sample-0${n}.jpg`)
const jpg = [1, 2, 3, 4, 5, 6].map((n) => readFileSync(photo(n)))

const OBJECT = { et: 'Eramu, Viimsi', ru: 'Частный дом, Виймси', en: 'House, Viimsi' }
const WORKER = { et: 'Mart Sepp', ru: 'Март Сепп', en: 'Mart Sepp' }
const CONTACT = {
  et: { company_name: 'Tamm Ehitus OÜ', name: 'Andres Tamm', phone: '+372 5555 0100', email: 'info@example.ee' },
  ru: { company_name: 'Tamm Ehitus OÜ', name: 'Андрес Тамм', phone: '+372 5555 0100', email: 'info@example.ee' },
}
CONTACT.en = CONTACT.et
const cp = (n) => ({ url: `/field-photos/${n}.jpg`, taken_at: '2026-11-25T11:20:00Z' })
const CLIENT_STAGES = CLIENT.stages.map((s, i) => ({ ...s, name: ['Фундамент', 'Каркас', 'Кровля'][i], confirmed_percent: [100, 100, 40][i] }))
const clientData = (lang, kind) => ({
  project_name: OBJECT[lang], disclaimer: CLIENT.disclaimer, contractor_contact: CONTACT[lang],
  overall_confirmed_percent: kind === 'empty' ? null : 72, last_confirmed_at: kind === 'empty' ? null : CLIENT_STAGES[1].updated_at,
  stages: kind === 'empty' ? [] : CLIENT_STAGES.map((s, i) => ({ ...s, photos: kind === 'nophotos' ? [] : [[cp(1), cp(2), cp(3)], [cp(4)], []][i] })),
})

const PHONE = { width: 360, height: 740 }
const PHONE_L = { width: 390, height: 844 }
const DESK = { width: 1440, height: 900 }
const scenes = []
const add = (name, o) => scenes.push({ name, lang: 'ru', scheme: 'light', size: PHONE_L, full: true, ...o })

for (const lang of ['et', 'ru']) for (const [w, size] of [['360', PHONE], ['390', PHONE_L], ['1440', DESK]]) for (const scheme of ['light', 'dark']) {
  const v = { lang, size, scheme }
  add(`w-home-${lang}-${w}-${scheme}`, { ...v, screen: 'w' })
  add(`c-photos-${lang}-${w}-${scheme}`, { ...v, screen: 'c' })
  add(`o-overview-${lang}-${w}-${scheme}`, { ...v, screen: 'o' })
}
for (const [lang, size, w] of [['et', PHONE, '360'], ['ru', PHONE_L, '390']]) {
  const v = { lang, size, screen: 'w', full: false }
  add(`w-report-empty-${lang}-${w}-light`, { ...v, act: openReport })
  add(`w-report-ready-${lang}-${w}-light`, { ...v, act: async (p) => { await openReport(p); await fill(p) } })
  add(`w-sent-${lang}-${w}-light`, { ...v, act: async (p) => { await openReport(p); await fill(p); await send(p); await p.waitForSelector('[data-link-notice="sent"], [data-link-notice="created"], [data-link-notice]') } })
  add(`w-sending-slow-${lang}-${w}-light`, { ...v, submitMs: 6000, act: async (p) => { await openReport(p); await fill(p); await send(p); await p.waitForTimeout(1200) } })
  add(`w-offline-saved-${lang}-${w}-light`, { ...v, full: true, act: async (p, ctx) => { await openReport(p); await fill(p); await goOffline(p, ctx); await send(p); await p.waitForSelector('[data-link-drafts]') } })
  add(`w-send-error-${lang}-${w}-light`, { ...v, full: true, worker: 'ratelimit', act: async (p) => { await openReport(p); await fill(p); await send(p); await p.waitForSelector('[data-link-drafts]') } })
  add(`w-loading-${lang}-${w}-light`, { ...v, loadMs: 20000, settle: 900 })
  const c = { lang, size, screen: 'c' }
  add(`c-nophotos-${lang}-${w}-light`, { ...c, client: 'nophotos' })
  add(`c-empty-${lang}-${w}-light`, { ...c, client: 'empty' })
  add(`c-loading-${lang}-${w}-light`, { ...c, loadMs: 20000, settle: 900, full: false })
  add(`c-offline-${lang}-${w}-light`, { ...c, full: false, act: async (p, ctx) => { await goOffline(p, ctx) } })
  add(`o-loading-${lang}-${w}-light`, { lang, size, screen: 'o', loadMs: 20000, settle: 900, full: false })
}

/** setOffline does not reach mocked routes, so the send is refused by hand. */
async function goOffline(p, ctx) {
  await ctx.setOffline(true)
  await ctx.route('**/api/worker-link-submit', (route) => route.abort('internetdisconnected'))
  await p.waitForTimeout(200)
}
async function openReport(p) {
  await p.locator('[data-link-stages] li').nth(1).locator('button').first().click()
  await p.waitForSelector('[data-sheet="link-report"]')
  await p.waitForTimeout(250)
}
async function fill(p) {
  await p.locator('[data-sheet="link-report"] input[type=file]').nth(1).setInputFiles([photo(2)])
  await p.waitForSelector('[data-link-photos] img')
  await p.locator('[data-stepper]').getByRole('button', { name: '+10' }).click()
  await p.waitForTimeout(200)
}
async function send(p) { await p.locator('[data-sheet="link-report"] [data-main]').last().click() }

/** Smallest visible text and buttons / links under 56 px, in CSS px. */
const measure = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' }
  let min = 99
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent.trim() && seen(n.parentElement)) min = Math.min(min, parseFloat(getComputedStyle(n.parentElement).fontSize))
  const small = [...document.querySelectorAll('button, a[href], [role=radio]')].filter(seen).filter((e) => e.getBoundingClientRect().height < 55.5)
    .map((e) => `${(e.getAttribute('aria-label') ?? e.innerText).trim().replace(/\s+/g, ' ').slice(0, 24)}:${Math.round(e.getBoundingClientRect().height)}`)
  return { h: document.documentElement.scrollHeight, minText: min, under56: small, overflow: document.documentElement.scrollWidth - innerWidth }
}

const browser = await chromium.launch({ executablePath: await findChrome(), headless: !LOOK })
const report = {}
let failed = 0
async function shoot(s) {
  const phone = s.size.width < 1000
  const ctx = await browser.newContext({ viewport: s.size, colorScheme: s.scheme, locale: { et: 'et-EE', ru: 'ru-RU', en: 'en-GB' }[s.lang], deviceScaleFactor: phone && !LOOK ? 2 : 1, hasTouch: phone, isMobile: phone })
  try {
    await installDemoFixtures(ctx, { as: s.screen === 'o' ? 'gc' : null, lang: s.lang })
    // worker pages are light and client/owner pages dark by role (src/lib/theme.ts): force what the scene asks for
    await ctx.addInitScript((v) => localStorage.setItem('bp-theme', v), s.scheme)
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (s.screen !== 'o') {
      await installLinksPublicMocks(ctx, { worker: s.worker ?? 'ok' })
      await ctx.route('**/fixture-photos/**', (route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg[route.request().url().length % 6] }))
      await ctx.route('**/field-photos/**', (route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg[Number(route.request().url().match(/(\d)\.jpg/)[1]) - 1] }))
      await ctx.route('**/api/worker-link-stages', (route) => json(route, { ...STAGES, project_name: OBJECT[s.lang], worker_name: WORKER[s.lang], project_status: 'active', company_can_write: true, expires_at: '2027-06-30T10:00:00Z', stages: STAGES.stages.map((x, i) => ({ ...x, name: ['Фундамент', 'Кровля', 'Электрика', 'Отделка'][i] })) }))
      await ctx.route('**/api/worker-link-reports**', (route) => json(route, { reports: REPORTS }))
      await ctx.route('**/api/client-view', (route) => json(route, clientData(s.lang, s.client ?? 'photos')))
      if (s.submitMs) await ctx.route('**/api/worker-link-submit', async (route) => { await wait(s.submitMs); await route.fallback().catch(() => {}) })
      if (s.loadMs) await ctx.route('**/api/{worker-link-stages,worker-link-reports**,client-view}', async (route) => { await wait(s.loadMs); await route.abort().catch(() => {}) })
    } else {
      await ctx.route('**/storage/v1/object/sign/**/*.*', (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg[route.request().url().length % 6] }) : route.fallback()))
      if (s.loadMs) await ctx.route('**/rest/v1/{stage_history,project_stages,issues,photos}**', async (route) => { await wait(s.loadMs); await route.abort().catch(() => {}) })
    }
    const page = await ctx.newPage()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const path = s.screen === 'w' ? `/w#t=${WORKER_TOKEN}` : s.screen === 'c' ? `/c#t=${CLIENT_TOKEN}` : '/project/p1'
    await page.goto(base + path, { waitUntil: s.loadMs ? 'load' : 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    if (LOOK) return
    await page.waitForTimeout(s.settle ?? 300)
    if (s.act) { await s.act(page, ctx); await page.waitForTimeout(300) }
    const m = await page.evaluate(measure)
    if (s.full) {
      // lazy photos load only near the screen
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) } scrollTo(0, 0) })
      await page.waitForTimeout(250)
    }
    await page.screenshot({ path: join(out, `${s.name}.jpg`), type: 'jpeg', quality: 78, fullPage: s.full })
    report[s.name] = { ...m, errors }
  } catch (err) {
    failed++
    report[s.name] = { failed: String(err).split('\n')[0] }
  } finally { if (!LOOK) await ctx.close() }
}
if (LOOK) {
  const lang = ['et', 'ru', 'en'].find((l) => process.argv.includes(l)) ?? 'et'
  for (const [screen, size, scheme] of [['w', PHONE_L, 'light'], ['c', PHONE_L, 'light'], ['o', DESK, 'light']]) await shoot({ name: screen, screen, lang, scheme, size })
  for (const [k, v] of Object.entries(report)) if (v.failed) console.log(k, v.failed)
  console.log('Three windows are open on demo data. Close them all or press Ctrl+C to stop.')
  await new Promise((r) => browser.on('disconnected', r))
  process.exit(0)
}
const queue = scenes.filter((s) => s.name.includes(only))
const t0 = Date.now()
await Promise.all(Array.from({ length: 7 }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await shoot(s) }))
await browser.close()
writeFileSync(join(out, 'measure.json'), JSON.stringify(Object.fromEntries(Object.entries(report).sort()), null, 1))
for (const [k, v] of Object.entries(report).sort()) if (v.failed || v.errors.length || v.overflow > 0) console.log(k, JSON.stringify(v))
console.log(`capture: scenes=${Object.keys(report).length} failed=${failed} ${((Date.now() - t0) / 1000).toFixed(0)}s`)
process.exit(failed ? 1 : 0)
