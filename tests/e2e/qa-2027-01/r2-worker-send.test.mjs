// QA 2027-01 round 2, worker report sending on /w:
// R1-10 stale «saved, not sent» notice, R1-11 big report on a slow line, R1-12 photos lost on reload,
// R1-13 error hidden under «Saada», R1-14 honest error texts and no fast retry, R1-36 report id without randomUUID,
// R1-40 a non-image file refused at once.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-worker-send.test.mjs
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksPublicMocks, WORKER_TOKEN } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

const W = `/w#t=${WORKER_TOKEN}`
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
// a valid 1×1 PNG (the grey one in fixtures-links-public.mjs has a broken CRC and does not decode)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const small = (name = 'a.png') => ({ name, mimeType: 'image/png', buffer: PNG })
let BIG // a 1600×1200 noise JPEG: stays large after the app compresses it
before(async () => {
  const p = await browser.newPage()
  const b64 = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1200
    const g = c.getContext('2d'); const img = g.createImageData(1600, 1200)
    for (let i = 0; i < img.data.length; i++) img.data[i] = (i % 4 === 3) ? 255 : Math.floor(Math.random() * 256)
    g.putImageData(img, 0, 0)
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]
  })
  BIG = { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }
  await p.close()
})

async function open({ width = 412, setup } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height: 800 }, locale: 'et-EE' })
  await installFixtures(ctx, { as: null, locale: 'et' })
  await installLinksPublicMocks(ctx)
  if (setup) await setup(ctx)
  const page = await ctx.newPage()
  await page.goto(BASE + W, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Tee aruanne' }).waitFor({ timeout: 10000 })
  return { ctx, page }
}
const sheet = (page) => page.locator('[data-sheet="link-report"]')
const gallery = (page) => sheet(page).locator('input[type="file"]').nth(1)
const saada = (page) => sheet(page).locator('footer button').last()
async function startReport(page, files = [small()]) {
  await page.getByRole('button', { name: 'Tee aruanne' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Katus/ }).click()
  await sheet(page).waitFor()
  await gallery(page).setInputFiles(files)
  await sheet(page).getByRole('button', { name: '+10' }).click()
}
const body = (page) => page.evaluate(() => document.body.innerText)

test('R1-10: after the queue delivers the report, «Salvestatud telefoni, saatmata» goes away', async () => {
  let calls = 0
  const { ctx, page } = await open({ setup: (c) => c.route('**/api/worker-link-submit', (r) => (++calls === 1 ? r.abort('internetdisconnected') : r.fallback())) })
  try {
    await startReport(page)
    await saada(page).click()
    await page.locator('[data-link-notice]').first().waitFor({ timeout: 10000 })
    // the app retries on its own; once the report is through, no notice may still say it was not sent
    await page.waitForFunction(() => !document.querySelector('[data-link-notice="failed"]'), null, { timeout: 30000 })
    assert.ok(calls >= 2, `submit calls ${calls}`)
  } finally { await ctx.close() }
})

test('R1-12: chosen photos survive a reload; «Jätka aruannet» opens them again', async () => {
  const { ctx, page } = await open()
  try {
    await startReport(page)
    await sheet(page).locator('img').first().waitFor()
    await page.waitForTimeout(1500) // the draft write is async (IndexedDB)
    await page.reload({ waitUntil: 'networkidle' })
    const half = page.locator('[data-link-half-done]')
    await half.waitFor({ timeout: 10000 })
    assert.match(await half.innerText(), /Katus/)
    await half.getByRole('button', { name: 'Jätka aruannet' }).click()
    await sheet(page).waitFor()
    // the photo comes back from IndexedDB after the sheet opens: wait for it, a slow runner needs more than a frame
    const back = await sheet(page).locator('img').first().waitFor({ timeout: 10000 }).then(() => true, () => false)
    assert.equal(back, true, 'the photo is not back in the form')
  } finally { await ctx.close() }
})

test('R1-13: on a 360 px phone the error stands above «Saada», not under it', async () => {
  const { ctx, page } = await open({ width: 360, setup: (c) => c.route('**/api/worker-link-submit', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'stage_not_found' }) })) })
  try {
    await startReport(page)
    await saada(page).click()
    const alert = sheet(page).locator('[role="alert"]').first()
    await alert.waitFor({ timeout: 10000 })
    const a = await alert.boundingBox()
    const b = await saada(page).boundingBox()
    assert.ok(a && b && a.y + a.height <= b.y + 1, `error bottom ${a && a.y + a.height}, button top ${b?.y}`)
  } finally { await ctx.close() }
})

test('R1-14: a server error (500) is not explained as «no network»', async () => {
  const { ctx, page } = await open({ setup: (c) => c.route('**/api/worker-link-submit', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'request_failed' }) })) })
  try {
    await startReport(page)
    await saada(page).click()
    await page.getByText(/Server ei vastanud/).first().waitFor({ timeout: 10000 })
    assert.doesNotMatch(await body(page), /Võrku pole/)
  } finally { await ctx.close() }
})

test('R1-14: full photo storage says so and does not upload the photos again every 15 s', async () => {
  let calls = 0
  const { ctx, page } = await open({ setup: (c) => c.route('**/api/worker-link-submit', (r) => { calls += 1; return r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'storage_limit_exceeded' }) }) }) })
  try {
    await startReport(page)
    await saada(page).click()
    await page.getByText(/fotode ruum on täis/).first().waitFor({ timeout: 10000 })
    await page.waitForTimeout(18000)
    assert.equal(calls, 1, `submit calls in 18 s: ${calls}`)
  } finally { await ctx.close() }
})

test('R1-36: without crypto.randomUUID the report id is still a UUID', async () => {
  const sent = []
  const { ctx, page } = await open({
    setup: async (c) => {
      await c.addInitScript(() => { try { delete Crypto.prototype.randomUUID } catch { /* none */ } })
      await c.route('**/api/worker-link-submit', (r) => { sent.push(r.request().postDataJSON()); return r.fallback() })
    },
  })
  try {
    await startReport(page)
    await saada(page).click()
    await page.waitForFunction(() => !document.querySelector('[data-sheet="link-report"]'), null, { timeout: 15000 })
    assert.ok(sent.length >= 1)
    assert.match(sent[0].client_request_id, UUID)
  } finally { await ctx.close() }
})

test('R1-40: a file that is not a picture is refused when chosen, not after «Saada»', async () => {
  const { ctx, page } = await open()
  try {
    await page.getByRole('button', { name: 'Tee aruanne' }).click()
    await page.getByRole('dialog').getByRole('button', { name: /^Katus/ }).click()
    await sheet(page).waitFor()
    await gallery(page).setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: Buffer.from('this is not a picture') })
    await sheet(page).getByText(/ei ole foto/).waitFor({ timeout: 5000 })
    assert.equal(await sheet(page).locator('img').count(), 0, 'a broken thumbnail is shown')
  } finally { await ctx.close() }
})

test('R1-11: a big report on a slow line is waited for (the answer comes after 30 s), not cut off at 20 s', { timeout: 120000 }, async () => {
  const sent = []
  const { ctx, page } = await open({
    setup: (c) => c.route('**/api/worker-link-submit', async (r) => {
      sent.push(r.request().postData()?.length ?? 0)
      await new Promise((res) => setTimeout(res, 30000)) // the upload of a big report on weak 3G
      return r.fallback()
    }),
  })
  try {
    await startReport(page, [BIG])
    await saada(page).click()
    // delivered on the first try: the sheet closes with «Saadetud», no timeout text, one request
    await page.waitForFunction(() => !document.querySelector('[data-sheet="link-report"]'), null, { timeout: 60000 })
    await page.waitForTimeout(500)
    const text = await body(page)
    assert.doesNotMatch(text, /Vastust pole/)
    assert.doesNotMatch(text, /Salvestatud telefoni, saatmata/)
    assert.equal(sent.length, 1, `submit requests: ${sent.length}`)
    assert.ok(sent[0] > 400_000, `body ${sent[0]} bytes: the test photo is too small to need more than 20 s`)
  } finally { await ctx.close() }
})
