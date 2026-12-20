// The token of a new link is shown exactly once, in the «Ссылка создана»
// sheet (src/components/links/LinkSection.tsx). This check creates a worker
// and a client link on the fixture stand and fails if that sheet does not
// open, does not show the token, or closes by itself. It also checks that the
// sheet, once the link is copied, closes with «Готово» and with the system Back,
// leaving no stale history entry behind (one Back = one sheet). Before the copy
// both only warn (QA 2027-01 R1-17; tests/e2e/qa-2027-01/r2-owner-first-10min.test.mjs).
//
// Regression: the create sheet closed in the same render as the token sheet
// opened; its deferred history.back() popped the token sheet's new history
// entry, and the token sheet closed itself before the owner could copy it.
//
// Serves the existing dist/ (built against the fixture Supabase;
// node scripts/run-checks.mjs builds it).
//
//   node scripts/check-link-sheets.mjs
// Last line: `check-link-sheets: cases=… failures=…`; exit 1 on any failure.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { findChrome, installFixtures } from './lib/fixtures.mjs'
import { installLinksOwnerMocks } from './lib/fixtures-links-owner.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const assets = join(dist, 'assets')
if (!existsSync(join(dist, 'index.html')) || !readdirSync(assets).some((f) => f.endsWith('.js') && readFileSync(join(assets, f), 'utf8').includes('fixture.supabase.co'))) {
  console.error('check-link-sheets: dist/ missing or not built with VITE_SUPABASE_URL=https://fixture.supabase.co (node scripts/run-checks.mjs builds it).')
  process.exit(1)
}
const chrome = await findChrome()
if (!chrome) { console.error('check-link-sheets: no local Chrome/Edge found; set CHROME_PATH.'); process.exit(1) }
const server = await preview({ root, logLevel: 'silent', preview: { port: 4397, strictPort: false, open: false, host: '127.0.0.1' } })
const base = (server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:4397/').replace(/\/$/, '')
const browser = await chromium.launch({ executablePath: chrome })

const failures = []
let cases = 0
// [kind, viewport width, how the token sheet is closed]
const CASES = [
  ['worker', 1440, 'done'], ['client', 1440, 'back'],
  ['worker', 390, 'back'], ['client', 390, 'done'],
]
for (const [kind, width, close] of CASES) {
  cases += 1
  const where = `${kind} link, ${width}px, close by ${close}`
  const touch = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch, locale: 'ru-RU' })
  await installFixtures(ctx, { as: 'gc' })
  await installLinksOwnerMocks(ctx)
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.goto(`${base}/project/p1/links`, { waitUntil: 'networkidle', timeout: 30000 })
    const section = page.locator(`[data-links="${kind}"]`)
    await section.locator('> button').first().click()
    const form = page.locator(`[data-sheet="create-${kind}-link"]`)
    await form.waitFor({ timeout: 5000 })
    const before = await page.evaluate(() => window.history.length)
    await form.locator('input').first().fill('Проверка ссылки')
    await form.locator('button[type="submit"]').click()

    const created = page.locator(`[data-sheet="created-${kind}-link"]`)
    if (!(await created.waitFor({ timeout: 5000 }).then(() => true, () => false))) {
      failures.push(`${where}: the «link created» sheet did not open`)
      continue
    }
    // it must still be there after any deferred history work has run
    await page.waitForTimeout(1000)
    if (!(await created.isVisible())) { failures.push(`${where}: the «link created» sheet closed by itself`); continue }
    if (await form.count()) failures.push(`${where}: the create sheet is still open under the token sheet`)
    const url = await created.locator('input[readonly]').inputValue()
    if (!url.includes(`fixture-token-${kind}-`)) failures.push(`${where}: no token in the link field («${url}»)`)

    // QA 2027-01 R1-17: before the link is copied or sent, «Готово» and Back only warn; copy it first
    await created.locator('footer button').first().click()
    await created.locator('[role="status"]').first().waitFor({ timeout: 3000 }).catch(() => {})
    if (close === 'done') await created.locator('footer button').last().click()
    else await page.goBack({ waitUntil: 'commit' }).catch(() => {})
    await page.waitForTimeout(500)
    if (await created.count()) failures.push(`${where}: the sheet did not close by ${close}`)
    if (!page.url().endsWith('/project/p1/links')) failures.push(`${where}: left the links screen (${page.url()})`)
    // one history entry for the whole create → token flow, and it is gone now
    const after = await page.evaluate(() => [window.history.length, window.history.state?.bpSheet ?? null])
    if (after[1] !== null) failures.push(`${where}: a sheet history entry is left behind (${after[1]})`)
    if (close === 'done' && after[0] > before + 1) failures.push(`${where}: history grew by ${after[0] - before} entries`)
    if (errors.length) failures.push(`${where}: page errors: ${errors.join(' | ')}`)
  } catch (err) {
    failures.push(`${where}: ${String(err).slice(0, 160)}`)
  } finally {
    await ctx.close()
  }
}
await browser.close()
await new Promise((r) => server.httpServer.close(r))

if (failures.length) {
  console.log('FAILURES:')
  for (const f of failures) console.log(`  ${f}`)
}
console.log(`check-link-sheets: cases=${cases} failures=${failures.length}`)
process.exit(failures.length ? 1 : 0)
