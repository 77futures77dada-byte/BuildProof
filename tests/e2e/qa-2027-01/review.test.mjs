import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, pathOf, tr, SUPA, failRoute, delaySupabase, patchRest, json, overflowX, wideThings, LONG, sleep, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const rows = (page) => page.locator('[data-review-row]')

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`review gc ${device}/${locale}: 3 pending rows, Confirm + Send back, no overflow/errors`, () => withPage({ device, locale, as: 'gc', owner: {} }, async ({ page, errors }) => {
    await go(page, '/review')
    assert.equal(await rows(page).count(), 3)
    assert.ok(await page.getByRole('button', { name: tr(locale, 'review.confirm') }).first().isVisible())
    assert.ok(await page.getByRole('button', { name: tr(locale, 'review.return') }).first().isVisible())
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(errors, [])
  }))
}

test('review: confirm shows undo bar; undo restores row and sends nothing', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  const sent = []
  await page.route(`${SUPA}/rest/v1/rpc/review_stage_report`, (r) => { sent.push(r.request().postDataJSON()); return json(r, null) })
  await go(page, '/review')
  await page.getByRole('button', { name: tr('et', 'review.confirm') }).first().click()
  const undo = page.getByRole('button', { name: /Võta kõik tagasi/ })
  await undo.waitFor()
  await undo.click()
  await page.waitForTimeout(1200)
  assert.equal(await page.getByRole('button', { name: tr('et', 'review.confirm') }).count(), 3)
  assert.equal(sent.length, 0)
}))

test('review: confirm without undo posts review_stage_report(p_confirm=true) once', () => withPage({ locale: 'en', as: 'gc', owner: {} }, async ({ page }) => {
  const sent = []
  await page.route(`${SUPA}/rest/v1/rpc/review_stage_report`, (r) => { sent.push(r.request().postDataJSON()); return json(r, null) })
  await go(page, '/review')
  await page.getByRole('button', { name: tr('en', 'review.confirm') }).first().click()
  await page.waitForTimeout(9500)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].p_confirm, true)
}))

test('review: send back needs a reason; sends p_confirm=false with note', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  const sent = []
  await page.route(`${SUPA}/rest/v1/rpc/review_stage_report`, (r) => { sent.push(r.request().postDataJSON()); return json(r, null) })
  await go(page, '/review')
  await page.getByRole('button', { name: tr('et', 'review.return') }).first().click()
  const send = page.getByRole('button', { name: tr('et', 'review.returnSend') })
  await send.waitFor()
  assert.ok(await send.isDisabled(), 'enabled without a reason')
  await page.getByRole('radio', { name: tr('et', 'review.returnReason.tooHigh') }).click()
  await send.click()
  await page.waitForTimeout(1500)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].p_confirm, false)
  assert.ok(sent[0].p_note)
}))

test('review: decision 500 -> row shows an alert and stays actionable', () => withPage({ locale: 'en', as: 'gc', owner: {}, setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/rpc/review_stage_report`, 500) }, async ({ page }) => {
  await go(page, '/review')
  await page.getByRole('button', { name: tr('en', 'review.confirm') }).first().click()
  await page.locator('[data-review-row] [role="alert"]').first().waitFor({ timeout: 15000 })
}))

test('review: empty queue shows the empty text', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, ctx }) => {
  await ctx.route(`${SUPA}/rest/v1/stage_reports**`, (r) => r.request().method() === 'GET' ? json(r, []) : r.fallback())
  await go(page, '/review')
  await page.getByText(tr('et', 'review.empty')).waitFor()
}))

test('review: queue load error (500) is reported, not shown as empty queue', () => withPage({ locale: 'et', as: 'gc', owner: {}, setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/stage_reports**`, 500) }, async ({ page }) => {
  await go(page, '/review')
  await page.waitForTimeout(1500)
  assert.doesNotMatch(await text(page), new RegExp(tr('et', 'review.empty').slice(0, 20)), 'error shown as an empty queue')
}))

test('review: loading state (3 s) shows something while waiting', () => withPage({ locale: 'et', as: 'gc', owner: {}, setup: (ctx) => delaySupabase(ctx, 3000) }, async ({ page }) => {
  await go(page, '/review', { wait: 'commit' })
  // the REST answer is held for 3 s, so a busy/status marker must show up well before that
  await page.locator('[role="status"], [aria-busy="true"]').first().waitFor({ timeout: 2500 })
}))

test('review: long project and stage names (130 chars) do not overflow on pixel7', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', as: 'gc', owner: {} })
  try {
    await patchRest(s, 'stage_reports', (r) => r.map((x) => ({ ...x, projects: { name: LONG }, project_stages: { stage_templates: { name: LONG } } })))
    await go(s.page, '/review')
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
  } finally { await s.close() }
})

test('review: project filter chip narrows the list', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  await go(page, '/review')
  const chips = page.locator('[role="tab"], [role="radio"], button[aria-pressed]')
  const n = await rows(page).count()
  const second = page.getByRole('button', { name: /Elva, Kooli 5/ }).or(page.getByRole('radio', { name: /Elva, Kooli 5/ })).or(page.getByRole('tab', { name: /Elva, Kooli 5/ }))
  await second.first().click()
  await page.waitForTimeout(500)
  assert.ok((await rows(page).count()) < n, 'filter did nothing')
}))

test('review: review queue reachable from project overview ("Kontrolli aruandeid")', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  await go(page, '/project/p1')
  await page.getByRole('link', { name: new RegExp(tr('et', 'review.openQueue')) }).first().click()
  await page.waitForURL('**/review**')
}))
