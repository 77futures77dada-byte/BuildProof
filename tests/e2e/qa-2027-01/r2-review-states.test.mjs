// QA 2027-01 round 2, R1-9 and R1-3 (UI): «Kinnita» / «Saada tagasi» and other changes are off *before* a tap
// when the trial is over or the object is paused, with the reason and «Contact us to continue»; refused decisions
// say why; the worker link says the object takes no reports for now. Owner decision 2.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-review-states.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures, query } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksOwnerMocks } = await import(new URL('../../../scripts/lib/fixtures-links-owner.mjs', import.meta.url))
const { installLinksPublicMocks, STAGES, WORKER_TOKEN } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const pgError = (code) => ({ code: 'P0001', message: code, details: null, hint: null })

/** Owner, English UI. `canWrite` answers current_company_can_write; `paused` = project ids whose queue rows are paused. */
async function owner({ canWrite = true, paused = [], review, path = '/review' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' })
  const me = await installFixtures(ctx, { as: 'gc', locale: 'en' })
  await installLinksOwnerMocks(ctx, {})
  await ctx.route('**/rest/v1/rpc/current_company_can_write', (route) => json(route, canWrite))
  if (paused.length) {
    await ctx.route('**/rest/v1/stage_reports?**', (route) => {
      const rows = query('stage_reports', new URL(route.request().url()).searchParams, me)
      return json(route, rows.map((r) => ({ ...r, projects: { ...r.projects, status: paused.includes(r.project_id) ? 'paused' : 'active' } })))
    })
  }
  const sent = []
  await ctx.route('**/rest/v1/rpc/review_stage_report', (route) => {
    const body = route.request().postDataJSON()
    sent.push(body.p_report_id)
    return review ? review(route, body) : json(route, 'confirmed')
  })
  const page = await ctx.newPage()
  await page.goto(BASE + path)
  return { ctx, page, sent }
}
const confirmButtons = (page) => page.getByRole('button', { name: 'Confirm', exact: true })
const returnButtons = (page) => page.getByRole('button', { name: 'Send back', exact: true })
const rowOf = (page, project) => page.locator('[data-review-row]').filter({ has: page.locator('[data-review-project]', { hasText: project }) })

test('R1-9: trial over — every «Confirm» / «Send back» is off before a tap, with the reason and a contact button', async () => {
  const { ctx, page } = await owner({ canWrite: false })
  try {
    await page.locator('[data-review-row]').first().waitFor()
    await page.locator('[data-read-only]').waitFor()
    const n = await confirmButtons(page).count()
    assert.ok(n >= 2, `rows ${n}`)
    for (let i = 0; i < n; i++) {
      assert.ok(await confirmButtons(page).nth(i).isDisabled(), `Confirm ${i} is off`)
      assert.ok(await returnButtons(page).nth(i).isDisabled(), `Send back ${i} is off`)
    }
    assert.equal(await page.locator('[data-review-row] [data-write-lock="read_only"]').count(), n, 'each row says why')
    const contact = page.locator('[data-read-only] [data-contact-continue] a').first()
    assert.equal((await contact.innerText()).trim(), 'Contact us to continue')
    assert.ok(await contact.getAttribute('href'), 'the contact button goes somewhere')
  } finally { await ctx.close() }
})

test('R1-9: a paused object — its rows are off with «paused», other objects can still be confirmed', async () => {
  const { ctx, page } = await owner({ paused: ['p2'] })
  try {
    await page.locator('[data-review-row]').first().waitFor()
    const rows = await page.locator('[data-review-row]').count()
    const locked = page.locator('[data-review-row]:has([data-write-lock="paused"])')
    assert.equal(await locked.count(), 1, 'exactly the p2 row is locked')
    assert.ok(await locked.getByRole('button', { name: 'Confirm', exact: true }).isDisabled())
    assert.ok(await locked.getByRole('button', { name: 'Send back', exact: true }).isDisabled())
    const open = page.locator('[data-review-row]:not(:has([data-write-lock]))')
    assert.equal(await open.count(), rows - 1)
    assert.ok(await open.first().getByRole('button', { name: 'Confirm', exact: true }).isEnabled())
  } finally { await ctx.close() }
})

test('R1-9: the server answers company_read_only — no generic error; the queue turns read-only', async () => {
  const { ctx, page, sent } = await owner({ review: (route) => json(route, pgError('company_read_only'), 400) })
  try {
    await confirmButtons(page).first().waitFor()
    await confirmButtons(page).first().click()
    await page.locator('[data-read-only]').waitFor({ timeout: 15000 })
    assert.equal(sent.length, 1)
    const text = await page.evaluate(() => document.body.innerText)
    assert.ok(!text.includes('Something went wrong'), 'no generic error')
    assert.ok(await confirmButtons(page).first().isDisabled(), 'Confirm is off now')
  } finally { await ctx.close() }
})

test('R1-9: the server answers project_paused — that row is locked with «paused», not «failed»', async () => {
  const { ctx, page } = await owner({ review: (route) => json(route, pgError('project_paused'), 400) })
  try {
    await confirmButtons(page).first().waitFor()
    await confirmButtons(page).first().click()
    await page.locator('[data-review-row] [data-write-lock="paused"]').first().waitFor({ timeout: 15000 })
    assert.equal(await page.locator('[data-review-row="failed"]').count(), 0)
  } finally { await ctx.close() }
})

test('R1-9: a colleague reviewed it first (report_not_reviewable) — say so, then the row leaves', async () => {
  const { ctx, page } = await owner({ review: (route) => json(route, pgError('report_not_reviewable'), 400) })
  try {
    await confirmButtons(page).first().waitFor()
    const before = await page.locator('[data-review-row]').count()
    await confirmButtons(page).first().click()
    const gone = page.locator('[data-review-gone]')
    await gone.waitFor({ timeout: 15000 })
    assert.equal((await gone.innerText()).trim(), 'A colleague has already reviewed this report.')
    await page.waitForFunction((n) => document.querySelectorAll('[data-review-row]').length === n - 1, before, { timeout: 10000 })
  } finally { await ctx.close() }
})

test('R1-9: «Send back» refused as report_not_reviewable closes the sheet and says a colleague did it', async () => {
  const { ctx, page } = await owner({ review: (route) => json(route, pgError('report_not_reviewable'), 400) })
  try {
    await returnButtons(page).first().waitFor()
    await returnButtons(page).first().click()
    const sheet = page.locator('[data-sheet="review-return-reason"]')
    await sheet.waitFor()
    await sheet.getByRole('radio').first().click()
    await sheet.locator('footer button').first().click()
    await page.locator('[data-review-gone]').waitFor({ timeout: 10000 })
    assert.equal(await sheet.isVisible(), false, 'the sheet is closed')
  } finally { await ctx.close() }
})

test('R1-3: trial over — new object, new task and new worker link are off before a tap, with the reason', async () => {
  const { ctx, page } = await owner({ canWrite: false, path: '/dashboard' })
  try {
    const create = page.getByRole('button', { name: 'Create site', exact: true })
    await create.waitFor()
    await page.locator('[data-read-only]').waitFor() // the firm state has loaded
    assert.ok(await create.isDisabled(), 'Create site is off')
    await page.locator('[data-write-lock="read_only"]').first().waitFor()
    await page.goto(BASE + '/project/p1/tasks')
    const task = page.getByRole('button', { name: 'Create task' })
    await task.waitFor()
    await page.locator('[data-read-only]').waitFor()
    assert.ok(await task.isDisabled(), 'Create task is off')
    await page.goto(BASE + '/project/p1/links')
    const link = page.getByRole('button', { name: 'Create a worker link' })
    await link.waitFor()
    await page.locator('[data-read-only]').waitFor()
    assert.ok(await link.isDisabled(), 'Create a worker link is off')
    assert.ok(await page.locator('[data-links="worker"] [data-write-lock="read_only"]').count() === 1)
    // overview: the main action is the reason, not «Mark» / «Review»
    await page.goto(BASE + '/project/p1')
    await page.locator('[data-read-only]').waitFor()
    await page.getByText('The trial is over: changes are not saved.').first().waitFor()
    assert.equal(await page.locator('main [data-main]').count(), 0, 'no main action link')
  } finally { await ctx.close() }
})

test('owner decision 2: the worker link says the object takes no reports for now (trial over)', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 800 }, locale: 'et-EE' })
  await installFixtures(ctx, { as: null, locale: 'et' })
  await installLinksPublicMocks(ctx)
  // the link check tells the firm state (Codex C15)
  await ctx.route('**/api/worker-link-stages', (route) => json(route, { ...STAGES, company_can_write: false }))
  try {
    const page = await ctx.newPage()
    await page.goto(BASE + `/w#t=${WORKER_TOKEN}`, { waitUntil: 'networkidle' })
    const banner = page.locator('[data-link-project-state="read_only"]')
    await banner.waitFor({ timeout: 10000 })
    assert.match(await banner.innerText(), /ei võta ajutiselt aruandeid vastu/)
  } finally { await ctx.close() }
})
