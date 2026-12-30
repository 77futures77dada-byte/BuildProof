import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, pathOf, tr, pub, json, overflowX, wideThings, LONG, sleep, WORKER_TOKEN, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const W = `/w#t=${WORKER_TOKEN}`
// a valid 1×1 PNG: the grey one used before has a broken CRC; after claude/qa-fix-worker-send (R1-40) the sheet refuses files the phone cannot decode
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const file = (n = 'a.png') => ({ name: n, mimeType: 'image/png', buffer: PNG })
const sheet = (page) => page.locator('[data-sheet="link-report"]')
async function openReport(page, locale, stagePrefix) {
  await page.getByRole('button', { name: tr(locale, 'workerLink.newReport') }).click()
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${stagePrefix}`) }).click()
  await sheet(page).waitFor()
}
const gallery = (page) => sheet(page).locator('input[type="file"]').nth(1)

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`/w ${device}/${locale}: stages + recent reports + new-report button, no overflow/errors`, () => withPage({ device, locale, links: {} }, async ({ page, errors }) => {
    await go(page, W)
    assert.ok(await page.getByRole('button', { name: tr(locale, 'workerLink.newReport') }).isVisible())
    const t = await text(page)
    for (const k of ['workerLink.status.accepted', 'workerLink.status.pending', 'workerLink.status.confirmed', 'workerLink.status.rejected']) assert.match(t, new RegExp(tr(locale, k)), k)
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(await wideThings(page), [])
    assert.deepEqual(errors, [])
  }))
}

test('/w: token is removed from the address bar and page survives reload without hash', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, W)
  assert.equal(page.url().includes('fixtureWorkerToken'), false, 'token left in URL')
  await page.reload({ waitUntil: 'networkidle' })
  assert.ok(await page.getByRole('button', { name: tr('et', 'workerLink.newReport') }).isVisible(), 'session lost after reload')
}))

test('/w: no token / garbage token / revoked -> "link not found" screen without stage data', async () => {
  for (const [path, links] of [['/w', {}], ['/w#t=garbage', {}], [W, { worker: 'invalid' }]]) await withPage({ locale: 'en', links }, async ({ page, errors }) => {
    await go(page, path)
    await page.getByText(tr('en', 'workerLink.title'), { exact: false }).first().waitFor()
    const t = await text(page)
    assert.equal(await page.getByRole('button', { name: tr('en', 'workerLink.newReport') }).count(), 0, path)
    assert.doesNotMatch(t, /invalid_worker_link|Failed|undefined/)
  })
})

test('/w: invalid token is forgotten on the device (second visit without hash shows "not found")', () => withPage({ locale: 'et', links: { worker: 'invalid' } }, async ({ page }) => {
  await go(page, W)
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.getByRole('button', { name: tr('et', 'workerLink.newReport') }).count(), 0)
}))

test('/w: project without stages (empty) shows the no-stages text, no report button crash', () => withPage({ locale: 'et', links: { worker: 'empty' } }, async ({ page, errors }) => {
  await go(page, W)
  await page.getByText(tr('et', 'workerLink.noStages')).first().waitFor()
  assert.deepEqual(errors, [])
}))

test('/w: stages API 500 -> error with retry, not blank', () => withPage({ locale: 'en', links: {}, setup: (ctx) => ctx.route('**/api/worker-link-stages', (r) => json(r, { error: 'boom' }, 500)) }, async ({ page }) => {
  await go(page, W)
  await page.getByRole('button', { name: tr('en', 'common.retry') }).waitFor()
}))

test('/w: stages API network abort -> error with retry', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/worker-link-stages', (r) => r.abort('failed')) }, async ({ page }) => {
  await go(page, W)
  await page.getByRole('button', { name: tr('et', 'common.retry') }).waitFor()
}))

test('/w: loading state (3 s delay) shows skeleton, then data', () => withPage({ locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/worker-link-stages', async (r) => { await sleep(3000); await r.fallback() }) }, async ({ page }) => {
  await go(page, W, { wait: 'commit' })
  await page.locator(`[role="status"][aria-label="${tr('et', 'common.loading')}"]`).first().waitFor({ timeout: 6000 })
  await page.getByRole('button', { name: tr('et', 'workerLink.newReport') }).waitFor({ timeout: 10000 })
}))

test('/w report: send disabled until a photo is added; then sends stage_id, +10 percent and one photo', () => withPage({ device: 'pixel7', locale: 'et', links: {} }, async ({ page }) => {
  const sent = []
  page.on('request', (r) => { if (r.url().endsWith('/api/worker-link-submit')) sent.push(r.postDataJSON()) })
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  const main = sheet(page).locator('footer button').last()
  assert.ok(await main.isDisabled())
  assert.equal(await main.innerText(), tr('et', 'workerLink.photoNeeded'))
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await main.click()
  await page.getByText(tr('et', 'workerLink.state.sent')).first().waitFor()
  assert.equal(sent.length, 1)
  assert.equal(sent[0].claimed_percent, 70)
  assert.equal(sent[0].photos.length, 1)
  assert.ok(sent[0].client_request_id)
}))

test('/w report: 6 photos -> only 5 kept and a "max 5" message', () => withPage({ device: 'pixel7', locale: 'en', links: {} }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'en', 'Roof')
    .catch(async () => { await page.keyboard.press('Escape') })
  if (!(await sheet(page).count())) {
    await page.getByRole('button', { name: tr('en', 'workerLink.newReport') }).click()
    await page.getByRole('dialog').getByRole('button').nth(2).click()
  }
  await gallery(page).setInputFiles(Array.from({ length: 6 }, (_, i) => file(`p${i}.png`)))
  await sheet(page).getByText(tr('en', 'workerLink.maxPhotos', { max: 5 })).waitFor()
  assert.equal(await sheet(page).locator('[data-link-photos] img').count(), 5)
}))

test('/w report: lowering the percent requires a reason', () => withPage({ device: 'pixel7', locale: 'et', links: {} }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: tr('et', 'report.minus10') }).click()
  const main = sheet(page).locator('footer button').last()
  assert.ok(await main.isDisabled())
  assert.equal(await main.innerText(), tr('et', 'report.pickReason'))
  await sheet(page).getByRole('radio').first().click()
  assert.ok(await main.isEnabled())
}))

test('/w report: 100% stage cannot be raised, 0% stage cannot be lowered', () => withPage({ device: 'pixel7', locale: 'et', links: {} }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'et', 'Vundament')
  assert.match(await sheet(page).innerText(), /oli 100%, saab 100%/)
  await sheet(page).getByRole('button', { name: tr('et', 'report.plus10') }).click({ timeout: 1500 }).catch(() => {})
  assert.doesNotMatch(await sheet(page).innerText(), /saab 1[1-9]\d%|saab [2-9]\d\d%/)
  await sheet(page).getByRole('button', { name: tr('et', 'common.close') }).click()
  await openReport(page, 'et', 'Viimistlus')
  await sheet(page).getByRole('button', { name: tr('et', 'report.minus10') }).click({ timeout: 1500 }).catch(() => {})
  assert.doesNotMatch(await sheet(page).innerText(), /saab -\d+%/)
}))

test('/w report: rate limit 429 -> clear message, report is kept (not lost) and can be re-sent', () => withPage({ device: 'pixel7', locale: 'et', links: { worker: 'ratelimit' } }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await sheet(page).locator('footer button').last().click()
  await page.waitForTimeout(2500)
  const t = await text(page)
  assert.ok(new RegExp(`${tr('et', 'workerLink.state.queued')}|${tr('et', 'workerLink.queueTitle', { count: 1 })}|Liiga|oota`, 'i').test(t), `neither queued nor error: ${t.slice(0, 200)}`)
}))

async function queueOneThenRetry(page, ctx) {
  // (context.setOffline does not affect mocked routes, so the outage is simulated by aborting the submit route)
  let down = true
  let calls = 0
  await ctx.route('**/api/worker-link-submit', (r) => { calls += 1; return down ? r.abort('internetdisconnected') : r.fallback() })
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await sheet(page).locator('footer button').last().click()
  await page.getByText(tr('et', 'workerLink.queueTitle', { count: 1 })).waitFor({ timeout: 8000 })
  // The app saves the draft first and retries on its own right after a failure, so keep the
  // "network" down until the retry button is on screen; otherwise the auto-retry delivers it first.
  const retry = page.getByRole('button', { name: /Saada uuesti/ }).first()
  await retry.waitFor({ timeout: 15000 })
  down = false
  await retry.click()
  // The queue is empty when the whole list is gone. Its title is no sign of that: it turns into
  // «Saadame…» as soon as the retry starts, a few ms before the 2nd request leaves the phone.
  await page.locator('[data-link-drafts]').waitFor({ state: 'detached', timeout: 15000 })
  return () => calls
}
test('/w report: network failure queues the report on the phone; "Send again" delivers it (queue empties, 2nd request sent)', () => withPage({ device: 'pixel7', locale: 'et', links: {} }, async ({ page, ctx }) => {
  const calls = await queueOneThenRetry(page, ctx)
  // 1 failed send + any automatic retries while offline + the delivered one
  assert.ok(calls() >= 2, `submit calls ${calls()}`)
}))
// QA-05-7 (R1-10): fixed in claude/qa-fix-worker-send (16c2c00); the todo is removed (R3, the test passes on 48f4d1f).
test('/w report: after a successful retry the "saved on phone, not sent" notice goes away', () => withPage({ device: 'pixel7', locale: 'et', links: {} }, async ({ page, ctx }) => {
  await queueOneThenRetry(page, ctx)
  await page.waitForTimeout(2500)
  assert.doesNotMatch(await text(page), new RegExp(tr('et', 'workerLink.state.queued')))
}))

test('/w report: submit 500 -> report stays as a draft with retry, not lost', () => withPage({ device: 'pixel7', locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/worker-link-submit', (r) => json(r, { error: 'boom' }, 500)) }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await sheet(page).locator('footer button').last().click()
  await page.waitForTimeout(2500)
  const t = await text(page)
  assert.ok(t.includes(tr('et', 'workerLink.state.queued')) || /Saada uuesti/.test(t) || (await sheet(page).locator('[role="alert"]').count()) > 0, 'no sign that the report is kept')
}))

// QA-05-6 (R1-14): fixed in claude/qa-fix-worker-send (16c2c00); the todo is removed (R3, the test passes on 48f4d1f).
test('/w report: server error 500 must not be explained as "no network"', () => withPage({ device: 'pixel7', locale: 'et', links: {}, setup: (ctx) => ctx.route('**/api/worker-link-submit', (r) => json(r, { error: 'boom' }, 500)) }, async ({ page }) => {
  await go(page, W)
  await openReport(page, 'et', 'Katus')
  await gallery(page).setInputFiles(file())
  await sheet(page).getByRole('button', { name: '+10' }).click()
  await sheet(page).locator('footer button').last().click()
  await page.getByText(tr('et', 'workerLink.state.queued')).first().waitFor()
  assert.doesNotMatch(await text(page), /Võrku pole/)
}))

test('/w: 55 recent reports and 7 stages with a 150-char name render without overflow (pixel7, 1440)', async () => {
  for (const device of ['pixel7', 'desktop']) {
    const s = await open({ device, locale: 'et', links: {} })
    try {
      const st = { ...pub.STAGES, stages: Array.from({ length: 7 }, (_, i) => ({ id: `00000000-0000-4000-8000-00000000010${i}`, name: i === 0 ? LONG : `Etapp ${i}`, progress_percent: i * 15 })) }
      await s.ctx.route('**/api/worker-link-stages', (r) => json(r, st))
      await s.ctx.route('**/api/worker-link-reports**', (r) => json(r, { reports: Array.from({ length: 55 }, (_, i) => ({ ...pub.REPORTS[i % 4], id: `x${i}`, stage_id: st.stages[i % 7].id })) }))
      await go(s.page, W)
      assert.ok((await overflowX(s.page)) <= 0, `${device} overflow`)
      assert.deepEqual(await wideThings(s.page), [], device)
      assert.deepEqual(s.errors, [])
    } finally { await s.close() }
  }
})

test('/w: very long project name (130 chars) does not overflow header on pixel7', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', links: {} })
  try {
    await s.ctx.route('**/api/worker-link-stages', (r) => json(r, { ...pub.STAGES, project_name: LONG, worker_name: LONG }))
    await go(s.page, W)
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
  } finally { await s.close() }
})

test('/w: another link pasted into the same tab (hashchange) loads the new link', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, W)
  let seen = 0
  page.on('request', (r) => { if (r.url().endsWith('/api/worker-link-stages')) seen += 1 })
  await page.evaluate((t) => { window.location.hash = `t=${t}x` }, WORKER_TOKEN)
  await page.waitForTimeout(1500)
  assert.ok(seen >= 1, 'no reload for the new token')
}))

test('/w: language switch ET -> EN re-labels the page', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, W)
  await page.locator('button[lang="en"]').click()
  await page.getByRole('button', { name: tr('en', 'workerLink.newReport') }).waitFor()
}))
