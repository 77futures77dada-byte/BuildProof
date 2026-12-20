// QA 2027-01 R1-7: /review must send the access token that is current at send time.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317), see tests/e2e/qa-2027-01/README.md.
//   node --test tests/e2e/qa-2027-01/r2-review-token.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures, session, STORAGE_KEY } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksOwnerMocks } = await import(new URL('../../../scripts/lib/fixtures-links-owner.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Owner on /review with a stored session T1 that expires in `ttl` s; /auth/v1/token hands out T2. */
async function queue({ ttl, rpc }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' })
  const me = await installFixtures(ctx, { as: 'gc', locale: 'en' })
  await installLinksOwnerMocks(ctx, {})
  const nowS = Math.floor(Date.now() / 1000)
  const t1 = { ...session(me), access_token: 'T1.fixture.old', expires_in: ttl, expires_at: nowS + ttl }
  await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify(t1)])
  await ctx.route('**/auth/v1/token**', (route) => json(route, { ...session(me), access_token: 'T2.fixture.new', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 }))
  const seen = []
  await ctx.route('**/rest/v1/rpc/review_stage_report', (route) => {
    const auth = route.request().headers().authorization ?? ''
    seen.push(auth)
    return rpc(route, auth)
  })
  const page = await ctx.newPage()
  return { ctx, page, seen }
}

test('R1-7: a confirmation sent after the session was refreshed uses the new token', async () => {
  const { ctx, page, seen } = await queue({ ttl: 200, rpc: (route) => json(route, 'confirmed') })
  try {
    await page.clock.install({ time: new Date() })
    await page.goto(BASE + '/review')
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true }).first()
    await confirm.waitFor()
    // 4 minutes on the page: supabase-js refreshes T1 -> T2 in the background
    for (let i = 0; i < 4; i++) { await page.clock.runFor(60_000); await page.waitForTimeout(200) }
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').access_token, STORAGE_KEY)
    assert.equal(stored, 'T2.fixture.new', 'precondition: the auth client refreshed the session')
    await confirm.click()
    await page.clock.runFor(8_000) // past the 7 s undo window
    await page.waitForTimeout(500)
    assert.deepEqual(seen, ['Bearer T2.fixture.new'])
  } finally { await ctx.close() }
})

test('R1-7: a 401 on confirm is retried once with a refreshed token and the row leaves the queue', async () => {
  const { ctx, page, seen } = await queue({ ttl: 3600, rpc: (route, auth) => (auth.includes('T1') ? json(route, { code: 'PGRST301', message: 'JWT expired' }, 401) : json(route, 'confirmed')) })
  try {
    await page.goto(BASE + '/review')
    const rows = page.getByRole('button', { name: 'Confirm', exact: true })
    await rows.first().waitFor()
    const before = await rows.count()
    await rows.first().click()
    await page.waitForTimeout(9_000)
    assert.deepEqual(seen, ['Bearer T1.fixture.old', 'Bearer T2.fixture.new'])
    assert.equal(await rows.count(), before - 1, 'the confirmed row is gone, not marked failed')
  } finally { await ctx.close() }
})
