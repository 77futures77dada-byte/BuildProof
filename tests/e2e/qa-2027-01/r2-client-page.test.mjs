// QA 2027-01 round 2, the client page /c and client accounts:
// R1-20 who builds and how to reach them is on the first screen; R1-22 photos do not break after the 5-minute
// signed links run out; owner decision 5 (R1-6 UI): a client account sees nothing inside the app.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-client-page.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksPublicMocks, CLIENT, CLIENT_TOKEN } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const CONTACT = { name: 'Andres Tamm', company_name: 'Tamm Ehitus OÜ', phone: '+372 5555 0000', email: 'info@tamm.example' }

/** Client link on a phone (iPhone 13 height 664 px visible). `view(n)` answers the n-th GET /api/client-view. */
async function client({ view, photo, clock = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, locale: 'et-EE', isMobile: true, hasTouch: true })
  await installFixtures(ctx, { as: null, locale: 'et' })
  await installLinksPublicMocks(ctx)
  let calls = 0
  if (view) await ctx.route('**/api/client-view', (r) => (r.request().method() === 'GET' ? json(r, view(++calls)) : r.fallback()))
  if (photo) await ctx.route('**/fresh-photos/**', photo)
  const page = await ctx.newPage()
  if (clock) await page.clock.install({ time: new Date() })
  await page.goto(BASE + `/c#t=${CLIENT_TOKEN}`)
  await page.locator('[data-client-view]').waitFor({ timeout: 15000 })
  return { ctx, page, calls: () => calls }
}
/** CLIENT with photo URLs of generation `n` and the contractor contact (Codex C8 shape). */
const withPhotos = (n) => ({
  ...CLIENT,
  contractor_contact: CONTACT,
  stages: CLIENT.stages.map((s) => ({ ...s, photos: s.photos.map((p, i) => ({ ...p, url: `${BASE}/fresh-photos/${s.stage_id}-${i}.png?gen=${n}` })) })),
})

test('R1-20: who builds — firm, name, phone and e-mail — is above the stages and on the first screen', async () => {
  const { ctx, page } = await client({ view: () => ({ ...CLIENT, contractor_contact: CONTACT }) })
  try {
    const contact = page.locator('[data-client-contact]')
    await contact.waitFor()
    const box = await contact.boundingBox()
    assert.ok(box && box.y + box.height <= 664, `contact ends at ${box && box.y + box.height}px, the screen is 664px`)
    const before = await page.evaluate(() => {
      const c = document.querySelector('[data-client-contact]'); const s = document.querySelector('[data-client-stages]')
      return !!(c && s && (c.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING))
    })
    assert.ok(before, 'contact comes before the stages')
    assert.match(await contact.innerText(), /Tamm Ehitus OÜ · Andres Tamm/)
    assert.equal(await page.locator('[data-client-phone]').getAttribute('href'), 'tel:+37255550000')
    assert.equal(await page.locator('[data-client-email]').getAttribute('href'), 'mailto:info@tamm.example')
  } finally { await ctx.close() }
})

test('R1-20: with today\'s API (name only) the contractor name is still on the first screen', async () => {
  const { ctx, page } = await client({ view: () => ({ ...CLIENT, contractor_contact: { name: 'Andres Tamm' } }) })
  try {
    const contact = page.locator('[data-client-contact]')
    await contact.waitFor()
    const box = await contact.boundingBox()
    assert.ok(box && box.y + box.height <= 664)
    assert.equal(await page.locator('[data-client-phone]').count(), 0, 'no made-up phone')
  } finally { await ctx.close() }
})

test('R1-22: an expired photo link is replaced by a fresh one — the photo shows, no broken frame', async () => {
  const { ctx, page, calls } = await client({
    view: (n) => withPhotos(n),
    // first-generation links are «expired» (storage answers 400 after 300 s); fresh ones load
    photo: (r) => (r.request().url().includes('gen=1') ? r.fulfill({ status: 400, body: 'expired' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG })),
  })
  try {
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll('[data-client-stages] img')]
      return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0)
    }, null, { timeout: 15000 })
    assert.ok(calls() >= 2, `client-view calls ${calls()}`)
  } finally { await ctx.close() }
})

test('R1-22: the page fetches fresh photo links before the 5 minutes run out', async () => {
  const { ctx, page, calls } = await client({ view: (n) => withPhotos(n), photo: (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }), clock: true })
  try {
    assert.equal(calls(), 1)
    await page.clock.runFor(245_000)
    await page.waitForTimeout(500)
    assert.ok(calls() >= 2, `client-view calls ${calls()}`)
    const src = await page.locator('[data-client-stages] img').first().getAttribute('src')
    assert.match(src, /gen=[2-9]/)
  } finally { await ctx.close() }
})

// R3-1 (product bug, merge 1888c8d): Codex 5914e7a made isProfileConfigured() accept only gc/foreman/worker, so
// ProtectedRoute returns <ProfileNotConfigured/> («Ettevõtet ei seadistatud … Kontrolli uuesti») before its client branch
// (data-client-account-closed, fd87394) can run. On production profiles_select (016-030) hides the client's own profile,
// so the same screen comes from the failed create_company_and_profile (registration_closed). No data leaks (dashboard,
// links tests check that), but the decision-5 screen is never shown.
test('owner decision 5: a client account sees no project data, only how to follow the site by link', { todo: 'R3-1 client account gets «Ettevõtet ei seadistatud / Kontrolli uuesti» (ProfileNotConfigured) instead of the decision-5 screen: isProfileConfigured rejects role client before ProtectedRoute\'s client branch' }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'et-EE' })
  await installFixtures(ctx, { as: 'client', extended: true, locale: 'et' })
  try {
    const page = await ctx.newPage()
    await page.goto(BASE + '/dashboard')
    await page.locator('[data-client-account-closed]').waitFor({ timeout: 15000 })
    await page.goto(BASE + '/project/p1/issues')
    await page.locator('[data-client-account-closed]').waitFor({ timeout: 15000 })
    const text = await page.evaluate(() => document.body.innerText)
    assert.doesNotMatch(text, /Probleemid|Etapid|Torud/, 'no internal tabs or issues')
  } finally { await ctx.close() }
})
