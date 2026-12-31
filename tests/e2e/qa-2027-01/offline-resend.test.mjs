// /w: a report saved without a network goes out by itself or by «Saada uuesti», exactly once, and survives a reload.
// The network is real here: a small HTTP server passes the page through from QA_BASE and answers
// /api/worker-link-* like the backend (dedupe by client_request_id, a jump over the review threshold
// waits for the owner and leaves the stage % as it was), so `setOffline` cuts the real requests.
//   node --test tests/e2e/qa-2027-01/offline-resend.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { BASE, browser, closeBrowser, DEVICES, pub, tr, WORKER_TOKEN } from './_setup.mjs'
after(closeBrowser)

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const REVIEW_THRESHOLD = 25 // projects.review_threshold default (migration 006)
const RESEND = tr('et', 'send.resend')

async function backend() {
  // down: the API is unreachable while the phone still believes it is online (no `online` event)
  const st = { down: false, loseAnswer: false, slowMs: 0, posts: 0, reports: new Map(), stages: structuredClone(pub.STAGES) }
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, BASE).pathname
    const json = (body) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    if (path.startsWith('/api/') && st.down) return req.socket.destroy()
    if (path === '/api/worker-link-stages') return json(st.stages)
    if (path === '/api/worker-link-reports') return json({ reports: [...st.reports].map(([id, r]) => ({ id, stage_id: r.stage, claimed_percent: r.percent, status: r.status, created_at: r.deviceTime, taken_at: null, device_time: r.deviceTime.replace('Z', '+00:00'), uploaded_at: r.deviceTime, photos: [] })) })
    if (path === '/api/worker-link-submit') {
      const chunks = []
      for await (const c of req) chunks.push(c)
      const body = JSON.parse(Buffer.concat(chunks).toString())
      st.posts += 1
      const duplicate = st.reports.has(body.client_request_id)
      if (!duplicate) {
        const stage = st.stages.stages.find((s) => s.id === body.stage_id)
        const status = Math.abs(body.claimed_percent - stage.progress_percent) > REVIEW_THRESHOLD ? 'pending' : 'accepted'
        if (status === 'accepted') stage.progress_percent = body.claimed_percent
        st.reports.set(body.client_request_id, { stage: body.stage_id, deviceTime: body.device_time, percent: body.claimed_percent, photos: body.photos.length, status })
      }
      if (st.loseAnswer) {
        // the report is stored, the connection drops in the middle of the answer
        st.loseAnswer = false
        res.writeHead(200, { 'content-type': 'application/json', 'content-length': '500' })
        res.write('{')
        setTimeout(() => res.destroy(), 50)
        return
      }
      setTimeout(() => json({ report_id: body.client_request_id, status: st.reports.get(body.client_request_id).status, duplicate_request: duplicate }), st.slowMs)
      return
    }
    const page = await fetch(BASE + req.url)
    res.writeHead(page.status, { 'content-type': page.headers.get('content-type') ?? 'application/octet-stream' })
    res.end(Buffer.from(await page.arrayBuffer()))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return { st, base: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close() } }
}

async function withWorker(fn) {
  const api = await backend()
  const ctx = await (await browser()).newContext({ ...DEVICES.pixel7, locale: 'et-EE' })
  const page = await ctx.newPage()
  try {
    await page.goto(`${api.base}/w#t=${WORKER_TOKEN}`)
    await ready(page)
    await fn({ page, ctx, st: api.st })
  } finally { await ctx.close(); api.close() }
}
const ready = (page) => page.getByRole('button', { name: tr('et', 'workerLink.newReport'), disabled: false }).waitFor({ timeout: 15000 })
const list = (page) => page.locator('[data-link-drafts]')
const waiting = (page) => page.locator('[data-draft-state="queued"]')
const gone = (page, timeout) => list(page).waitFor({ state: 'detached', timeout })
const resend = (page) => list(page).getByRole('button', { name: RESEND })
const sent = (st) => [...st.reports.values()].map((r) => r.percent)
const stored = (st) => [...st.reports.values()].map(({ percent, photos, status }) => ({ percent, photos, status }))

async function report(page, ...steps) {
  const sheet = page.locator('[data-sheet="link-report"]')
  await page.getByRole('button', { name: tr('et', 'workerLink.newReport') }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Katus/ }).click()
  await sheet.locator('input[type="file"]').nth(1).setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  for (const s of steps) await sheet.getByRole(s.startsWith('report.reason.') ? 'radio' : 'button', { name: tr('et', s) }).click()
  await sheet.locator('footer button').last().click()
  await sheet.waitFor({ state: 'detached', timeout: 10000 })
}

test('offline report: says «not sent», goes out by itself when the network is back, once', () => withWorker(async ({ page, ctx, st }) => {
  await ctx.setOffline(true)
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  await page.getByText(tr('et', 'workerLink.queueTitle', { count: 1 })).waitFor()
  assert.equal(st.posts, 0)
  await ctx.setOffline(false)
  await page.locator('[data-link-notice="sent"]').waitFor({ timeout: 8000 })
  await gone(page, 8000)
  assert.deepEqual(stored(st), [{ percent: 70, photos: 1, status: 'accepted' }])
  assert.equal(st.posts, 1)
}))

test('server unreachable, no `online` event: «Saada uuesti» sends the report', () => withWorker(async ({ page, st }) => {
  st.down = true
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  st.down = false
  await resend(page).click()
  await gone(page, 8000)
  assert.deepEqual(sent(st), [70])
}))

test('reload without the API: the report and its photo stay on the phone; «Saada uuesti» sends it', () => withWorker(async ({ page, st }) => {
  st.down = true
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  await page.reload()
  await waiting(page).waitFor({ timeout: 15000 })
  await list(page).locator('img').waitFor()
  st.down = false
  await resend(page).click()
  await gone(page, 8000)
  assert.deepEqual(stored(st), [{ percent: 70, photos: 1, status: 'accepted' }])
}))

test('reload with the network back: the waiting report goes out at once, not at the first 15 s retry', () => withWorker(async ({ page, st }) => {
  st.down = true
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  st.down = false
  await page.reload()
  await ready(page)
  await gone(page, 8000)
  assert.deepEqual(sent(st), [70])
}))

test('network back + double tap on «Saada uuesti»: one report', () => withWorker(async ({ page, ctx, st }) => {
  await ctx.setOffline(true)
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  st.slowMs = 500
  await ctx.setOffline(false)
  await page.evaluate((label) => {
    const b = [...document.querySelectorAll('[data-link-drafts] button')].find((x) => x.textContent === label)
    b?.click(); b?.click()
    window.dispatchEvent(new Event('online'))
  }, RESEND)
  await gone(page, 8000)
  assert.deepEqual(sent(st), [70])
}))

test('the answer is lost after the server stored the report: the retry does not make a second one', () => withWorker(async ({ page, st }) => {
  st.loseAnswer = true
  await report(page, 'report.plus10')
  await waiting(page).waitFor()
  assert.equal(st.reports.size, 1)
  await resend(page).click()
  await gone(page, 8000)
  assert.equal(st.reports.size, 1)
  assert.ok(st.posts >= 2, `posts ${st.posts}`)
}))

test('decrease, the answer is lost after the server took it: the retry says «sent» and sends nothing again', () => withWorker(async ({ page, st }) => {
  st.loseAnswer = true
  await report(page, 'report.minus10', 'report.reason.rework')
  await waiting(page).waitFor()
  assert.deepEqual(stored(st), [{ percent: 50, photos: 1, status: 'accepted' }])
  await resend(page).click()
  await page.getByText(tr('et', 'workerLink.state.sent')).waitFor({ timeout: 8000 })
  await gone(page, 8000)
  assert.equal(st.reports.size, 1)
  assert.equal(st.posts, 1)
  // the draft is gone from the phone, not only from the screen
  await page.reload()
  await ready(page)
  await page.waitForTimeout(1000)
  assert.equal(await list(page).count(), 0)
}))

test('decrease that never reached the server, somebody else set the same percent: the photo stays on the phone', () => withWorker(async ({ page, ctx, st }) => {
  await ctx.setOffline(true)
  await report(page, 'report.minus10', 'report.reason.rework')
  await waiting(page).waitFor()
  st.stages.stages.find((s) => s.progress_percent === 60).progress_percent = 50
  await ctx.setOffline(false)
  await page.locator('[data-draft-state="stale"]').waitFor({ timeout: 8000 })
  await list(page).locator('img').waitFor()
  assert.equal(st.posts, 0)
  await list(page).getByRole('button', { name: tr('et', 'workerLink.sendWithCurrent', { percent: 50 }) }).click()
  await gone(page, 8000)
  assert.deepEqual(stored(st), [{ percent: 50, photos: 1, status: 'accepted' }])
}))

test('two offline reports on one stage: the second goes out too while the first waits for the owner', () => withWorker(async ({ page, ctx, st }) => {
  await ctx.setOffline(true)
  await report(page, 'report.plus25', 'report.plus10')
  await waiting(page).waitFor()
  await report(page, 'report.done100')
  await waiting(page).nth(1).waitFor()
  await ctx.setOffline(false)
  await gone(page, 10000)
  assert.deepEqual([...st.reports.values()].map((r) => [r.percent, r.status]), [[95, 'pending'], [100, 'pending']])
}))
