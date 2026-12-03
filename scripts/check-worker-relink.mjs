// Worker page (/w) with photos stuck on the phone behind a dead link.
// On the fixture stand (dist/ built against the fixture Supabase) it checks:
//   1. dead link: the reason is told apart (revoked / expired / not found),
//      one large «ask for a new link» hint, no «Отправить снова», photo kept;
//   2. new link of the same object: the photo moves to it and goes out with
//      the new token and the same client_request_id, then leaves the phone;
//   3. photo of another object: never sent, says «из другого объекта», and
//      goes away only by «Удалить» + confirmation.
// The phone state (localStorage links + IndexedDB draft) is seeded in the page.
//
//   node scripts/check-worker-relink.mjs
// Last line: `check-worker-relink: cases=… failures=…`; exit 1 on any failure.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { findChrome } from './lib/fixtures.mjs'
import { STAGES } from './lib/fixtures-links-public.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const assets = join(dist, 'assets')
if (!existsSync(join(dist, 'index.html')) || !readdirSync(assets).some((f) => f.endsWith('.js') && readFileSync(join(assets, f), 'utf8').includes('fixture.supabase.co'))) {
  console.error('check-worker-relink: dist/ missing or not built with VITE_SUPABASE_URL=https://fixture.supabase.co (node scripts/run-checks.mjs builds it).')
  process.exit(1)
}
const chrome = await findChrome()
if (!chrome) { console.error('check-worker-relink: no local Chrome/Edge found; set CHROME_PATH.'); process.exit(1) }
const server = await preview({ root, logLevel: 'silent', preview: { port: 4398, strictPort: false, open: false, host: '127.0.0.1' } })
const base = (server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:4398/').replace(/\/$/, '')
const browser = await chromium.launch({ executablePath: chrome })

// fixture constants, not secrets
const OLD = 'fixtureOldWorkerToken_0123456789abcdefghijk'
const NEW = 'fixtureNewWorkerToken_0123456789abcdefghijk'
const DRAFT_ID = '00000000-0000-4000-8000-00000000d001'
const STAGE = STAGES.stages[1]
const FUTURE = '2099-01-01T00:00:00.000Z'
const PAST = '2020-01-01T00:00:00.000Z'

const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** OLD always answers «link no longer works»; NEW is a live link of object p1. Records every submit. */
async function mockApi(ctx, submits) {
  const tokenOf = (route) => (route.request().headers().authorization ?? '').replace('Bearer ', '')
  await ctx.route('**/api/worker-link-stages', (route) => (tokenOf(route) === NEW
    ? json(route, 200, { ...STAGES, expires_at: FUTURE, project_status: 'active' })
    : json(route, 401, { error: 'invalid_worker_link' })))
  await ctx.route('**/api/worker-link-reports**', (route) => (tokenOf(route) === NEW
    ? json(route, 200, { reports: [] }) : json(route, 401, { error: 'invalid_worker_link' })))
  await ctx.route('**/api/worker-link-submit', (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}')
    submits.push({ token: tokenOf(route), id: body.client_request_id, photos: body.photos?.length ?? 0 })
    if (tokenOf(route) !== NEW) return json(route, 401, { error: 'invalid_worker_link' })
    return json(route, 200, { report_id: 'r-moved', status: 'pending', duplicate_request: false })
  })
}

/** Seed this phone: remembered links + one unsent draft with a photo. */
async function seed(page, { links, draft }) {
  await page.goto(`${base}/w`, { waitUntil: 'networkidle', timeout: 30000 })
  await page.evaluate(async ({ links, draft }) => {
    localStorage.setItem('bp-link-worker', JSON.stringify({ current: links[0]?.localId ?? null, links }))
    if (!draft) return
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('buildproof', 1)
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('drafts')) req.result.createObjectStore('drafts', { keyPath: 'draftId' }) }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    // 1×1 JPEG-ish bytes are enough: the fixture server never decodes them
    const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])], { type: 'image/jpeg' })
    await new Promise((resolve, reject) => {
      const t = db.transaction('drafts', 'readwrite')
      t.objectStore('drafts').put({ ...draft, photos: [photo] })
      t.oncomplete = resolve
      t.onerror = () => reject(t.error)
    })
    db.close()
  }, { links, draft })
}

const draftCount = (page) => page.evaluate(() => new Promise((resolve) => {
  const req = indexedDB.open('buildproof', 1)
  req.onsuccess = () => {
    const g = req.result.transaction('drafts', 'readonly').objectStore('drafts').count()
    g.onsuccess = () => { req.result.close(); resolve(g.result) }
  }
}))

const link = (localId, token, projectId, expiresAt = FUTURE) => ({
  localId, token, projectId, projectName: projectId ? 'Частный дом, Виймси' : null, workerName: projectId ? STAGES.worker_name : null, expiresAt, usedAt: localId === 'link:old' ? 1 : 2,
})
const draft = (owner, projectId = 'p1', lastError = 'auth') => ({
  draftId: DRAFT_ID, userId: owner, projectId, stageId: STAGE.id, stageName: STAGE.name, seenPercent: STAGE.progress_percent, newPercent: 80,
  reason: null, photo: null, storagePath: '', state: 'queued', createdAt: 1, attempts: 1, lastAttemptAt: 1, lastError, stalePercent: null,
  takenAt: null, deviceTime: '2026-11-27T10:00:00.000Z',
})

const failures = []
let cases = 0
async function scenario(name, fn) {
  cases += 1
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, locale: 'ru-RU' })
  const submits = []
  await mockApi(ctx, submits)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await fn(page, submits)
    if (errors.length) failures.push(`${name}: page errors: ${errors.join(' | ')}`)
  } catch (err) {
    failures.push(`${name}: ${String(err).slice(0, 200)}`)
  } finally {
    await ctx.close()
  }
}

// 1. dead link: reason + one hint, no «Отправить снова», photo kept
for (const [reason, links, withDraft] of [
  ['revoked', [link('link:old', OLD, 'p1', FUTURE)], true],
  ['expired', [link('link:old', OLD, 'p1', PAST)], true],
  ['not_found', [], false],
]) {
  await scenario(`dead link (${reason})`, async (page, submits) => {
    await seed(page, { links, draft: withDraft ? draft('link:old') : null })
    await page.goto(`${base}/w#t=${OLD}`, { waitUntil: 'networkidle', timeout: 30000 })
    const problem = page.locator('[data-link-invalid]')
    await problem.waitFor({ timeout: 5000 })
    const got = await problem.getAttribute('data-link-invalid')
    if (got !== reason) failures.push(`dead link (${reason}): reason shown as «${got}»`)
    if (!(await page.locator('[data-link-invalid-hint]').isVisible())) failures.push(`dead link (${reason}): no «ask for a new link» hint`)
    if (withDraft) {
      const list = page.locator('[data-link-drafts]')
      if (!(await list.isVisible())) failures.push(`dead link (${reason}): the saved photo is not listed`)
      const buttons = await list.locator('button').allInnerTexts()
      if (buttons.some((b) => /Отправить снова/.test(b))) failures.push(`dead link (${reason}): «Отправить снова» is shown`)
      if (await list.getByText('Ссылка больше не действует').count()) failures.push(`dead link (${reason}): per-photo «ссылка не действует» repeated`)
      if ((await draftCount(page)) !== 1) failures.push(`dead link (${reason}): the photo left the phone`)
    }
    if (submits.length) failures.push(`dead link (${reason}): ${submits.length} send(s) with a dead link`)
  })
}

// 2. new link of the same object: the photo moves and goes out once
await scenario('move to the new link', async (page, submits) => {
  // the old link still holds its token (never reopened after the owner revoked it)
  await seed(page, { links: [link('link:old', OLD, 'p1'), link('link:new', NEW, null)], draft: draft('link:old', 'p1', null) })
  await page.goto(`${base}/w#t=${NEW}`, { waitUntil: 'networkidle', timeout: 30000 })
  // the photo is not listed before it moves, so wait for the send itself, then for the phone to drop it
  for (let i = 0; i < 50 && !submits.length; i += 1) await page.waitForTimeout(200)
  for (let i = 0; i < 25 && (await draftCount(page)) !== 0; i += 1) await page.waitForTimeout(200)
  const sent = submits.filter((s) => s.token === NEW && s.id === DRAFT_ID)
  if (sent.length !== 1) failures.push(`move: expected 1 send with the new link, got ${sent.length} (all: ${JSON.stringify(submits)})`)
  if (submits.some((s) => s.token === OLD)) failures.push('move: a send went out with the dead link')
  if (sent[0] && sent[0].photos !== 1) failures.push('move: the photo did not travel with the report')
  if ((await draftCount(page)) !== 0) failures.push('move: the sent photo is still on the phone')
  if (await page.locator('[data-link-invalid]').count()) failures.push('move: the live link is shown as dead')
})

// 3. photo of another object: not sent, explained, deleted only after confirmation
await scenario('photo of another object', async (page, submits) => {
  await seed(page, { links: [link('link:old', null, 'p9'), link('link:new', NEW, null)], draft: draft('link:old', 'p9', 'auth') })
  await page.goto(`${base}/w#t=${NEW}`, { waitUntil: 'networkidle', timeout: 30000 })
  const item = page.locator('[data-other-draft]')
  await item.waitFor({ timeout: 5000 })
  if (!(await item.getByText('Это фото из другого объекта').isVisible())) failures.push('other object: no «Это фото из другого объекта»')
  if (submits.length) failures.push('other object: the photo was sent with this link')
  await item.getByRole('button', { name: 'Удалить' }).click()
  if ((await draftCount(page)) !== 1) failures.push('other object: deleted without confirmation')
  await item.getByRole('button', { name: 'Удалить' }).first().click()
  await page.waitForTimeout(300)
  if ((await draftCount(page)) !== 0) failures.push('other object: «Удалить» after confirmation did not delete')
})

await browser.close()
await new Promise((r) => server.httpServer.close(r))

if (failures.length) {
  console.log('FAILURES:')
  for (const f of failures) console.log(`  ${f}`)
}
console.log(`check-worker-relink: cases=${cases} failures=${failures.length}`)
process.exit(failures.length ? 1 : 0)
