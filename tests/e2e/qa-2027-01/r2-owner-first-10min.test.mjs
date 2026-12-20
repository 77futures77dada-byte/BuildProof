// QA 2027-01 round 2, the owner's first 10 minutes:
// R1-16 reports waiting for review are on the project list, R1-17 a created link cannot be lost by «Done» / «Back»,
// R1-18 a client link is not sent to an empty page without a word, R1-34 «Share» carries a ready text, WhatsApp / SMS.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-owner-first-10min.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksOwnerMocks } = await import(new URL('../../../scripts/lib/fixtures-links-owner.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

async function owner({ path, empty = false, as = 'gc', share = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' })
  await installFixtures(ctx, { as, locale: 'en' })
  await installLinksOwnerMocks(ctx, { empty })
  if (share) {
    await ctx.addInitScript(() => {
      window.__shared = []
      navigator.share = (data) => { window.__shared.push(data); return Promise.resolve() }
    })
  }
  const page = await ctx.newPage()
  await page.goto(BASE + path)
  return { ctx, page }
}

/** Owner creates a worker (or client) link on p1 and lands on the «link is ready» sheet. */
async function createLink(page, kind = 'worker', name = 'Peeter') {
  await page.getByRole('button', { name: kind === 'worker' ? 'Create a worker link' : 'Create a client link' }).click()
  const form = page.locator(`[data-sheet="create-${kind}-link"]`)
  await form.waitFor()
  await form.getByLabel(kind === 'worker' ? 'Worker name' : 'Client name').fill(name)
  await form.getByRole('button', { name: 'Create link' }).click()
  const ready = page.locator(`[data-sheet="created-${kind}-link"]`)
  await ready.waitFor()
  return ready
}

test('R1-16: reports waiting for review are the first line of «Needs attention» on the project list', async () => {
  const { ctx, page } = await owner({ path: '/dashboard' })
  try {
    const line = page.locator('[data-attention-item="review"]')
    await line.waitFor({ timeout: 10000 })
    assert.match(await line.innerText(), /3 reports wait for review/)
    assert.equal(await line.getAttribute('href'), '/review')
    const first = page.locator('[data-attention-item]').first()
    assert.equal(await first.getAttribute('data-attention-item'), 'review', 'review comes first')
    assert.equal(await page.locator('[data-attention="clear"]').count(), 0, 'no «all clear» while reports wait')
  } finally { await ctx.close() }
})

test('R1-17: «Done» before the link was copied does not throw it away; «Close anyway» does, after a warning', async () => {
  const { ctx, page } = await owner({ path: '/project/p1/links' })
  try {
    const ready = await createLink(page)
    const url = await ready.locator('input[readonly]').inputValue()
    await ready.getByRole('button', { name: 'Done' }).click()
    await ready.locator('[data-link-not-copied]').waitFor()
    assert.ok(await ready.isVisible(), 'still open after «Done»')
    await page.goBack()
    await page.waitForTimeout(300)
    assert.ok(await ready.isVisible(), 'still open after «Back»')
    await ready.getByRole('button', { name: 'Close anyway' }).click()
    await ready.waitFor({ state: 'detached' })
    // the link made in this tab can be shown again until the page is closed
    await page.locator('[data-link-show-again]').first().click()
    await ready.waitFor()
    assert.equal(await ready.locator('input[readonly]').inputValue(), url)
  } finally { await ctx.close() }
})

test('R1-17: after «Copy link» the sheet closes at once', async () => {
  const { ctx, page } = await owner({ path: '/project/p1/links' })
  try {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
    const ready = await createLink(page)
    await ready.getByRole('button', { name: 'Copy link' }).click()
    await ready.getByText('Link copied.').waitFor()
    await ready.getByRole('button', { name: 'Done' }).click()
    await ready.waitFor({ state: 'detached' })
  } finally { await ctx.close() }
})

test('R1-18: a client link with no open stage warns that the client would see an empty page', async () => {
  const { ctx, page } = await owner({ path: '/project/p1/links', empty: true })
  try {
    await page.getByRole('button', { name: 'Create a client link' }).click()
    const form = page.locator('[data-sheet="create-client-link"]')
    await form.locator('[data-client-empty-warning]').waitFor({ timeout: 10000 })
    assert.match(await form.locator('[data-client-empty-warning]').innerText(), /empty page/)
  } finally { await ctx.close() }
})

test('R1-34: «Share» sends a ready text with the name and the link; WhatsApp and SMS carry the same', async () => {
  const { ctx, page } = await owner({ path: '/project/p1/links', share: true })
  try {
    const ready = await createLink(page, 'worker', 'Peeter')
    const url = await ready.locator('input[readonly]').inputValue()
    await ready.getByRole('button', { name: 'Share' }).click()
    const shared = await page.evaluate(() => window.__shared)
    assert.equal(shared.length, 1)
    assert.match(shared[0].text ?? '', /Peeter/)
    assert.equal(shared[0].url, url)
    const wa = decodeURIComponent((await ready.locator('[data-link-whatsapp]').getAttribute('href')).split('text=')[1])
    assert.ok(wa.includes('Peeter') && wa.includes(url), wa)
    const sms = decodeURIComponent((await ready.locator('[data-link-sms]').getAttribute('href')).split('body=')[1])
    assert.ok(sms.includes(url))
  } finally { await ctx.close() }
})
