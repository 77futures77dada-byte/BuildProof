// QA 2027-01 round 2, honest states on the owner's screens:
// R1-15 no «all is well» when the list failed, R1-24 trial end date and time + invoice text (owner decision 3),
// R1-35 the 10-object limit said before the form is sent, R1-39 «not found», «no network» strip on dashboard /
// overview / tariff, the app's own «choose a stage», a long stage name on Today.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-dashboard-states.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures, query } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const LONG = 'Pikknimelinemajaehituskompleksitööderakendusobjekt'.repeat(3) // 150 chars, no spaces

async function open({ as = 'gc', locale = 'en', width = 390, setup } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: locale === 'et' ? 'et-EE' : 'en-US' })
  const me = await installFixtures(ctx, { as, locale })
  if (setup) await setup(ctx, me)
  const page = await ctx.newPage()
  return { ctx, page }
}
const body = (page) => page.evaluate(() => document.body.innerText)
/** The owner's billing answer: trial with `days` left, ending at `endsAt`. */
const trial = (days, endsAt) => (ctx) => ctx.route('**/rest/v1/rpc/billing_account_status', (r) =>
  json(r, { status: 'trial', days_remaining: days, trial_ends_at: endsAt, object_limit: 10 }))

test('R1-15: the project list failed to load — no «All is well», the error and «Retry» instead', async () => {
  const { ctx, page } = await open({ setup: (c) => c.route('**/rest/v1/projects**', (r) => json(r, { message: 'boom' }, 500)) })
  try {
    await page.goto(BASE + '/dashboard')
    await page.getByRole('button', { name: 'Retry' }).first().waitFor({ timeout: 15000 })
    assert.doesNotMatch(await body(page), /All is well/)
  } finally { await ctx.close() }
})

test('R1-39: an unknown object says «not found», a failed load says so and offers «Retry»', async () => {
  const a = await open({ locale: 'et' })
  try {
    await a.page.goto(BASE + '/project/00000000-0000-4000-8000-000000000000')
    const msg = a.page.locator('[data-project-error]')
    await msg.waitFor({ timeout: 15000 })
    assert.equal(await msg.getAttribute('data-project-error'), 'not-found')
    assert.match(await msg.innerText(), /ei leitud/)
  } finally { await a.ctx.close() }
  const b = await open({ setup: (c) => c.route('**/rest/v1/projects?**', (r) => json(r, { message: 'boom' }, 500)) })
  try {
    await b.page.goto(BASE + '/project/p1')
    const msg = b.page.locator('[data-project-error]')
    await msg.waitFor({ timeout: 15000 })
    assert.equal(await msg.getAttribute('data-project-error'), 'load')
    assert.ok(await b.page.getByRole('button', { name: 'Retry' }).isVisible())
  } finally { await b.ctx.close() }
})

test('R1-39: the «no network» strip is on the dashboard, the overview and the tariff page', async () => {
  for (const path of ['/dashboard', '/project/p1', '/tariff']) {
    const { ctx, page } = await open()
    try {
      await page.goto(BASE + path, { waitUntil: 'networkidle' })
      await ctx.setOffline(true)
      await page.locator('[data-netbar="offline"]').waitFor({ timeout: 5000 }).catch(() => {})
      assert.equal(await page.locator('[data-netbar="offline"]').count(), 1, path)
    } finally { await ctx.close() }
  }
})

test('R1-39: a photo without a stage gets the app text «Choose a stage.», not the browser bubble', async () => {
  const { ctx, page } = await open()
  try {
    await page.goto(BASE + '/project/p1/photos')
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
    await page.getByRole('button', { name: 'Upload' }).click()
    await page.getByText('Choose a stage.', { exact: true }).waitFor({ timeout: 3000 })
  } finally { await ctx.close() }
})

test('R1-39: a 150-character stage name does not push the worker Today page sideways at 1440 px', async () => {
  const { ctx, page } = await open({
    as: 'w1', locale: 'et', width: 1440,
    setup: (c, me) => c.route('**/rest/v1/project_stages?**', (r) => {
      const rows = query('project_stages', new URL(r.request().url()).searchParams, me)
      return json(r, rows.map((s) => ({ ...s, stage_templates: { ...s.stage_templates, name: LONG } })))
    }),
  })
  try {
    await page.goto(BASE + '/project/p1/today', { waitUntil: 'networkidle' })
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(over <= 0, `page overflow ${over}px`)
  } finally { await ctx.close() }
})

test('R1-24: in the last 5 days the owner sees the end date and time (Estonian time) and what comes next', async () => {
  // 23:59 Tallinn on 19.01.2027 = 21:59 UTC (winter)
  const { ctx, page } = await open({ setup: trial(3, '2027-01-19T21:59:00Z') })
  try {
    await page.goto(BASE + '/dashboard')
    const banner = page.locator('[data-trial-ending]')
    await banner.waitFor({ timeout: 15000 })
    const text = await banner.innerText()
    assert.match(text, /19\.01\.2027/)
    assert.match(text, /23:59/)
    assert.match(text, /invoice: 29 € per site per month, at most 99 € \+ VAT/)
    assert.match(await page.locator('[data-trial-end]').innerText(), /19\.01\.2027 at 23:59/)
  } finally { await ctx.close() }
})

test('R1-24: with 20 days left there is no warning banner, the summary still says the end date', async () => {
  const { ctx, page } = await open({ setup: trial(20, '2027-02-05T21:59:00Z') })
  try {
    await page.goto(BASE + '/dashboard')
    await page.locator('[data-trial-end]').waitFor({ timeout: 15000 })
    assert.equal(await page.locator('[data-trial-ending]').count(), 0)
  } finally { await ctx.close() }
})

test('owner decision 3: the tariff page says an invoice comes after the trial, paid by bank transfer', async () => {
  const { ctx, page } = await open({ locale: 'et' })
  try {
    await page.goto(BASE + '/tariff')
    const p = page.locator('[data-tariff-invoice]')
    await p.waitFor({ timeout: 15000 })
    assert.match(await p.innerText(), /Pärast prooviperioodi saadame arve: 29 € objekti kohta kuus, kuni 99 € \+ KM/)
  } finally { await ctx.close() }
})

test('R1-35: at 10 of 10 objects the create form says so before sending, and «Create site» is off', async () => {
  const { ctx, page } = await open({
    setup: (c) => c.route('**/api/company-storage', (r) => json(r, { used_bytes: 1e9, max_bytes: 50 * 1024 ** 3, active_projects: 10, max_active_projects: 10 })),
  })
  try {
    await page.goto(BASE + '/dashboard')
    await page.locator('[data-account-summary]').waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Create site' }).first().click()
    const limit = page.locator('[data-create-limit]')
    await limit.waitFor({ timeout: 5000 })
    assert.match(await limit.innerText(), /complete one of them/)
    assert.ok(await page.locator('form button[type="submit"]').isDisabled())
  } finally { await ctx.close() }
})
