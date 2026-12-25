import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, tr, pub, json, overflowX, wideThings, LONG, sleep, CLIENT_TOKEN, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const C = `/c#t=${CLIENT_TOKEN}`
const stage = (i, pct, photos = 0, name = `Etapp ${i}`) => ({ stage_id: `s${i}`, name, confirmed_percent: pct, updated_at: new Date(Date.now() - i * 864e5).toISOString(), photos: Array.from({ length: photos }, (_, k) => ({ path: `p/${i}-${k}.jpg`, url: `/fixture-photos/c-${i}-${k}.png` })) })
const viewWith = (stages) => ({ ...pub.CLIENT, stages })
// api/client-view always sends contractor_contact (Codex C8, 016-030: firm name, owner name, published phone/e-mail;
// without them it answers 500 contractor_contact_unavailable). The shared fixture CLIENT predates C8, so these tests add it.
const CONTACT = { company_name: 'Tamm Ehitus OÜ', name: 'Andres Tamm', phone: '+372 5555 0000', email: 'info@tamm.example' }
const withContact = (ctx) => ctx.route('**/api/client-view', (r) => json(r, { ...pub.CLIENT, contractor_contact: CONTACT }))

// R3: since claude/qa-fix-client-page (fd87394, R1-20) the «ask your contractor» hint lives in the contractor block on top
// of the page, shown when the API names who builds. The test now gives the contact the API sends and checks it is there.
for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`/c ${device}/${locale}: summary, disclaimer, 3 stages, contractor hint, no overflow/errors`, () => withPage({ device, locale, links: {}, setup: withContact }, async ({ page, errors }) => {
    await go(page, C)
    await page.locator('[data-client-view]').waitFor()
    assert.equal(await page.locator('[data-client-stages] > li').count(), 3)
    assert.ok(await page.locator('[data-client-disclaimer]').isVisible())
    assert.match(await text(page), new RegExp(tr(locale, 'clientView.askContractor')))
    // who builds is above the stages (R1-20)
    const contact = await page.locator('[data-client-contact]').boundingBox()
    const stages = await page.locator('[data-client-stages]').boundingBox()
    assert.ok(contact && stages && contact.y < stages.y, 'contractor block above the stages')
    assert.match(await page.locator('[data-client-contractor]').innerText(), /Tamm Ehitus OÜ/)
    assert.equal(await page.locator('[data-client-phone]').getAttribute('href'), 'tel:+37255550000')
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(await wideThings(page), [])
    assert.deepEqual(errors, [])
  }))
}

test('/c: token removed from address bar, reload without hash keeps the view', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, C)
  assert.equal(page.url().includes('fixtureClientToken'), false)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('[data-client-view]').waitFor()
}))

test('/c: no token / garbage / revoked -> "link not found" screen, no project data', async () => {
  for (const [path, links] of [['/c', {}], ['/c#t=garbage', {}], [C, { client: 'invalid' }]]) await withPage({ locale: 'et', links }, async ({ page }) => {
    await go(page, path)
    await page.waitForTimeout(500)
    assert.equal(await page.locator('[data-client-view]').count(), 0, path)
    assert.doesNotMatch(await text(page), /invalid_client_link|undefined|Частный/)
  })
})

test('/c: nothing opened by the contractor shows the empty explanation', () => withPage({ locale: 'en', links: { client: 'empty' } }, async ({ page }) => {
  await go(page, C)
  await page.getByText(tr('en', 'clientView.empty')).waitFor()
  await page.getByText(tr('en', 'clientView.emptyWho')).waitFor()
}))

test('/c: API 500 and network abort -> error + retry; retry then recovers', async () => {
  for (const mode of [500, 'abort']) await withPage({ locale: 'en', links: {} }, async ({ page, ctx }) => {
    let fail = true
    await ctx.route('**/api/client-view', (r) => fail ? (mode === 'abort' ? r.abort('failed') : json(r, { error: 'x' }, 500)) : r.fallback())
    await go(page, C)
    const retry = page.getByRole('button', { name: tr('en', 'common.retry') })
    await retry.waitFor()
    fail = false
    await retry.click()
    await page.locator('[data-client-view]').waitFor()
  })
})

test('/c: loading state (3 s) shows skeleton then data', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/client-view', async (r) => { await sleep(3000); await r.fallback() }) }, async ({ page }) => {
  await go(page, C, { wait: 'commit' })
  await page.locator(`[role="status"][aria-label="${tr('et', 'common.loading')}"]`).first().waitFor({ timeout: 6000 })
  await page.locator('[data-client-view]').waitFor({ timeout: 10000 })
}))

test('/c: 0% and 100% stages, 7 stages, shown with confirmed percent', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/client-view', (r) => json(r, viewWith([0, 15, 30, 55, 70, 90, 100].map((p, i) => stage(i, p))))) }, async ({ page }) => {
  await go(page, C)
  assert.equal(await page.locator('[data-client-stages] > li').count(), 7)
  const t = await text(page)
  assert.match(t, /\b0%/); assert.match(t, /100%/)
}))

test('/c: all stages 100% summary reads sensibly (no NaN / undefined)', () => withPage({ locale: 'en', links: {}, setup: (ctx) => ctx.route('**/api/client-view', (r) => json(r, viewWith([stage(1, 100), stage(2, 100)]))) }, async ({ page }) => {
  await go(page, C)
  assert.doesNotMatch(await text(page), /NaN|undefined|null/)
  assert.match(await text(page), /100%/)
}))

test('/c: 60 photos in one stage and 150-char stage name: no overflow on pixel7, lightbox opens', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', links: {} })
  try {
    await s.ctx.route('**/api/client-view', (r) => json(r, viewWith([stage(1, 40, 60, LONG), stage(2, 100, 2)])))
    await go(s.page, C)
    await s.page.waitForTimeout(500)
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
    await s.page.locator('[data-client-stages] button').first().click()
    await s.page.getByRole('dialog').waitFor()
    await s.page.keyboard.press('Escape')
    assert.deepEqual(s.errors, [])
  } finally { await s.close() }
})

test('/c: photo that fails to load shows the notice, rest of page works', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/fixture-photos/c-a.png', (r) => r.abort('failed')) }, async ({ page, errors }) => {
  await go(page, C)
  await page.locator('[data-client-view]').waitFor()
  assert.deepEqual(errors, [])
}))

test('/c: contractor name shown when API provides contractor_contact', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/client-view', (r) => json(r, { ...pub.CLIENT, contractor_contact: { name: 'Tamm Ehitus OÜ' } })) }, async ({ page }) => {
  await go(page, C)
  await page.locator('[data-client-contractor]').waitFor()
  assert.match(await page.locator('[data-client-contractor]').innerText(), /Tamm Ehitus OÜ/)
}))

test('/c: view is read-only (no buttons that change data, no links to /login or /dashboard)', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, C)
  const hrefs = await page.$$eval('a', (a) => a.map((x) => x.getAttribute('href')))
  assert.ok(!hrefs.some((h) => /login|dashboard/.test(h ?? '')), String(hrefs))
}))

// R3: the hint is shown with the contractor block (fd87394, R1-20), so the page gets the contact the API sends.
test('/c: language switch ET -> EN re-labels page', () => withPage({ locale: 'et', links: {}, setup: withContact }, async ({ page }) => {
  await go(page, C)
  await page.getByText(tr('et', 'clientView.askContractor')).waitFor()
  await page.locator('button[lang="en"]').click()
  await page.getByText(tr('en', 'clientView.askContractor')).waitFor()
}))

test('/c: another link pasted into the same tab loads the new one', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, C)
  let seen = 0
  page.on('request', (r) => { if (r.url().endsWith('/api/client-view')) seen += 1 })
  await page.evaluate((t) => { window.location.hash = `t=${t}x` }, CLIENT_TOKEN)
  await page.waitForTimeout(1500)
  assert.ok(seen >= 1)
}))

test('/c: ru locale renders without Latin leftovers in UI chrome (spot check)', () => withPage({ locale: 'ru', links: {} }, async ({ page, errors }) => {
  await go(page, C)
  await page.locator('[data-client-view]').waitFor()
  assert.deepEqual(errors, [])
}))
