// claude/design-field: what the redesign of /w, /c and the object overview promises (docs/design-field/README.md).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, go, tr, sleep, WORKER_TOKEN, CLIENT_TOKEN, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const W = `/w#t=${WORKER_TOKEN}`
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const file = { name: 'a.png', mimeType: 'image/png', buffer: PNG }
const sheet = (page) => page.locator('[data-sheet="link-report"]')
const small = (page, root) => page.evaluate((r) => [...document.querySelectorAll(`${r} button, ${r} a[href]`)]
  .map((e) => ({ n: (e.getAttribute('aria-label') ?? e.innerText).trim(), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h > 1 && x.h < 56), root)
const phone = { device: 'pixel7', locale: 'et' }

test('/w: camera of a stage row -> photo, +10, send: the sheet opens with this stage and the photo in it', () => withPage({ ...phone, links: {} }, async ({ page, errors }) => {
  const sent = []
  page.on('request', (r) => { if (r.url().endsWith('/api/worker-link-submit')) sent.push(r.postDataJSON()) })
  await go(page, W)
  const chooser = page.waitForEvent('filechooser')
  await page.locator('[data-link-stages] li').nth(1).locator('[data-stage-camera]').click()
  await (await chooser).setFiles(file)
  await sheet(page).locator('[data-link-photos] img').waitFor()
  const plus = sheet(page).getByRole('button', { name: '+10' })
  const before = await plus.boundingBox()
  await plus.click()
  const next = await plus.boundingBox()
  // 1 px: the sheet may still be finishing its 160 ms rise
  assert.ok(Math.abs(next.y - before.y) <= 1, '+10 moved under the finger after the first tap')
  await sheet(page).locator('footer button').last().click()
  const done = page.locator('[data-link-notice="created"], [data-link-notice="sent"]')
  await done.waitFor()
  assert.match(await done.innerText(), /70%/)
  assert.equal(sent[0].claimed_percent, 70)
  assert.deepEqual(errors, [])
}))

test('/w: every target on the page and in the report form is at least 56 px high', () => withPage({ ...phone, links: {} }, async ({ page }) => {
  await go(page, W)
  assert.deepEqual(await small(page, 'body'), [])
  await page.locator('[data-link-stages] li').nth(1).locator('button').first().click()
  await sheet(page).locator('input[type=file]').nth(1).setInputFiles(file)
  await sheet(page).locator('[data-link-photos] img').waitFor()
  assert.deepEqual((await small(page, '[data-sheet="link-report"]')).filter((x) => !x.n), [])
  assert.deepEqual((await small(page, '[data-sheet="link-report"] footer')), [])
}))

test('/w: the form can be closed while a slow report goes up; the result is said on the page', () => withPage({ ...phone, links: {}, setup: (ctx) => ctx.route('**/api/worker-link-submit', async (r) => { await sleep(2500); await r.fallback() }) }, async ({ page }) => {
  await go(page, W)
  await page.locator('[data-link-stages] li').nth(1).locator('button').first().click()
  await sheet(page).locator('input[type=file]').nth(1).setInputFiles(file)
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await sheet(page).locator('footer button').last().click()
  await sheet(page).locator('[data-sending]').waitFor()
  await sheet(page).getByRole('button', { name: tr('et', 'common.close') }).click()
  await sheet(page).waitFor({ state: 'detached' })
  await page.locator('[data-link-notice="created"], [data-link-notice="sent"]').waitFor()
  assert.equal(await page.locator('[data-link-drafts]').count(), 0)
}))

test('/c: the firm with its phone comes first, then the figure, then the stages', () => withPage({ ...phone, links: {}, setup: (ctx) => ctx.route('**/api/client-view', async (r) => {
  await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    project_name: 'Eramu, Viimsi', disclaimer: 'x', overall_confirmed_percent: 72, last_confirmed_at: '2026-11-26T10:00:00Z',
    contractor_contact: { company_name: 'Tamm Ehitus OÜ', name: 'Andres Tamm', phone: '+372 5555 0100', email: 'info@example.ee' },
    stages: [{ stage_id: 'a', name: 'Фундамент', confirmed_percent: 100, updated_at: '2026-11-18T10:00:00Z', photos: [] }, { stage_id: 'b', name: 'Кровля', confirmed_percent: 40, updated_at: '2026-11-26T10:00:00Z', photos: [] }],
  }) })
}) }, async ({ page, errors }) => {
  await go(page, `/c#t=${CLIENT_TOKEN}`)
  const y = async (s) => (await page.locator(s).boundingBox()).y
  const order = [await y('[data-client-phone]'), await y('[data-client-summary]'), await y('[data-client-next]'), await y('[data-client-stages]')]
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
  assert.match(await page.locator('[data-client-next]').innerText(), /Katus/)
  assert.equal(await page.locator('[data-client-no-photos]').count(), 1)
  assert.equal(await page.locator('[data-client-stages] img').count(), 0)
  assert.deepEqual(errors, [])
}))

for (const device of ['desktop', 'pixel7']) test(`overview ${device}: decisions come first and hold the only yellow button`, () => withPage({ device, locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1')
  const block = page.locator('[data-block="decisions"]')
  await block.waitFor()
  assert.equal(await page.locator('main [data-main]').count(), 1)
  assert.equal(await block.locator('[data-main]').count(), 1)
  const state = await page.getByText('44%').first().boundingBox()
  assert.ok((await block.boundingBox()).y < state.y)
}))
