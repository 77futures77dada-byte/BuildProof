// QA 2027-01 round 4 · worker-errors on /w:
// R3-13 409 company_project_limit_exceeded and the platform's 413 have their own words and are not retried
//       on their own; a rate limit shows one hint, not two;
// R1-40 the camera came back without a photo → say so and offer the gallery;
// R3-12 the header on a 360 px phone does not jump when a long object name arrives (CLS < 0.1).
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-worker-errors.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'
import { readFileSync } from 'node:fs'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksPublicMocks, WORKER_TOKEN, STAGES } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

const ET = JSON.parse(readFileSync(new URL('../../../src/i18n/locales/et.json', import.meta.url), 'utf8'))
const W = `/w#t=${WORKER_TOKEN}`
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const small = () => ({ name: 'a.png', mimeType: 'image/png', buffer: PNG })

async function open({ width = 412, setup, wait = true } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height: 800 }, locale: 'et-EE' })
  await installFixtures(ctx, { as: null, locale: 'et' })
  await installLinksPublicMocks(ctx)
  if (setup) await setup(ctx)
  const page = await ctx.newPage()
  if (wait) {
    await page.goto(BASE + W, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Tee aruanne' }).waitFor({ timeout: 10000 })
  }
  return { ctx, page }
}
const sheet = (page) => page.locator('[data-sheet="link-report"]')
const cameraInput = (page) => sheet(page).locator('input[type="file"][capture]')
const gallery = (page) => sheet(page).locator('input[type="file"]').nth(1)
const saada = (page) => sheet(page).locator('footer button').last()
const body = (page) => page.evaluate(() => document.body.innerText)
async function openSheet(page) {
  await page.getByRole('button', { name: 'Tee aruanne' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Katus/ }).click()
  await sheet(page).waitFor()
}
async function sendReport(page) {
  await openSheet(page)
  await gallery(page).setInputFiles([small()])
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await saada(page).click()
}
const submitAnswer = (status, answer, counter) => (c) => c.route('**/api/worker-link-submit', (r) => {
  counter.calls += 1
  return typeof answer === 'string'
    ? r.fulfill({ status, contentType: 'text/plain', body: answer })
    : r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(answer) })
})

test('R3-13: 409 company_project_limit_exceeded says the firm is over its object limit and is not retried every 15 s', async () => {
  const n = { calls: 0 }
  const { ctx, page } = await open({ setup: submitAnswer(409, { error: 'company_project_limit_exceeded' }, n) })
  try {
    await sendReport(page)
    await page.getByText(ET.linkPage.error.projectLimit).first().waitFor({ timeout: 10000 })
    assert.doesNotMatch(await body(page), new RegExp(ET.linkPage.error.generic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await page.waitForTimeout(18000)
    assert.equal(n.calls, 1, `submit calls in 18 s: ${n.calls}`)
    assert.ok(await page.getByRole('button', { name: ET.send.resend }).isVisible(), 'the worker can send it by hand once the owner acts')
  } finally { await ctx.close() }
})

test('R3-13: the platform 413 (not our JSON) asks for fewer photos and is not retried', async () => {
  const n = { calls: 0 }
  const { ctx, page } = await open({ setup: submitAnswer(413, 'Request Entity Too Large\nFUNCTION_PAYLOAD_TOO_LARGE', n) })
  try {
    await sendReport(page)
    await page.getByText(ET.linkPage.error.tooLarge).first().waitFor({ timeout: 10000 })
    await page.waitForTimeout(18000)
    assert.equal(n.calls, 1, `submit calls in 18 s: ${n.calls}`)
    assert.equal(await page.getByRole('button', { name: ET.send.resend }).count(), 0, 'the same report never fits: no «Saada uuesti»')
  } finally { await ctx.close() }
})

test('R3-13: a rate limit shows one hint (its own «in 10 minutes»), not a second «we keep trying»', async () => {
  const n = { calls: 0 }
  const { ctx, page } = await open({ setup: submitAnswer(429, { error: 'worker_link_rate_limit' }, n) })
  try {
    await sendReport(page)
    const drafts = page.locator('[data-link-drafts]')
    await drafts.waitFor({ timeout: 10000 })
    await drafts.getByText(ET.linkPage.error.rateLimit).first().waitFor({ timeout: 10000 })
    const text = await drafts.innerText()
    assert.ok(!text.includes(ET.workerLink.queuedHint), 'no second hint')
  } finally { await ctx.close() }
})

test('R1-40: the camera comes back without a photo → a clear note, and «Galeriist» becomes the main button', async () => {
  const { ctx, page } = await open()
  try {
    await openSheet(page)
    assert.equal(await sheet(page).locator('[data-camera-cancelled]').count(), 0)
    await cameraInput(page).dispatchEvent('cancel')
    const note = sheet(page).locator('[data-camera-cancelled]')
    await note.waitFor()
    assert.equal((await note.innerText()).trim(), ET.workerLink.cameraCancelled)
    const galleryBtn = sheet(page).getByRole('button', { name: ET.workerLink.fromGallery })
    assert.equal(await galleryBtn.getAttribute('data-main'), '', 'gallery is the primary action now')
    await gallery(page).setInputFiles([small()])
    await sheet(page).locator('[data-link-photos] img').first().waitFor()
    assert.equal(await note.count(), 0, 'the note goes away once a photo is in')
  } finally { await ctx.close() }
})

for (const name of ['Tartu, Vaksali 12 · korteriremont', 'Tartu, Vaksali 12 · apartment renovation']) test(`R3-12: on a 360 px phone «${name}» (demo seed) does not move the page (CLS < 0.1)`, async () => {
  const long = { ...STAGES, project_name: name }
  const { ctx, page } = await open({ width: 360, wait: false, setup: async (c) => {
    await c.route('**/api/worker-link-stages', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(long) }) })
    await c.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) })
  } })
  try {
    await page.goto(BASE + W)
    const header = page.locator('header').first()
    await header.waitFor()
    const before = (await header.boundingBox()).height
    await page.locator('[data-link-stages], [data-link-stage]').first().waitFor({ timeout: 10000 })
    await page.waitForTimeout(800)
    const afterH = (await header.boundingBox()).height
    const cls = await page.evaluate(() => window.__cls)
    assert.ok(cls < 0.1, `layout shift ${cls.toFixed(3)}`)
    assert.equal(Math.round(afterH), Math.round(before), `header ${before} → ${afterH}`)
    assert.equal((await page.locator('[data-link-title]').innerText()).trim(), name, 'the whole name is shown, never cut')
  } finally { await ctx.close() }
})
