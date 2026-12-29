// «Inimesed»: the answer of POST /api/invite stays on screen and is told honestly.
// The e-mail form exists only with VITE_EMAIL_GATE_OPEN=true; the shared fixture build has it closed,
// so the flag check is opened in the served script instead of making a second build.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, overflowX, text, tr, withPage } from './_setup.mjs'

after(closeBrowser)

const GATE = /[\w$]+\.VITE_EMAIL_GATE_OPEN\s*===\s*(["'`])true\1/g
async function openGate(ctx) {
  await ctx.route('**/assets/*.js', async (route) => {
    const res = await route.fetch()
    const body = await res.text()
    await route.fulfill({ response: res, body: body.replace(GATE, 'true') })
  })
}
const EMAIL = 'uus.inimene@example.ee'

async function invite(locale, answer, check, { device = 'desktop', role = 'worker' } = {}) {
  let calls = 0
  await withPage({ locale, device, as: 'gc', setup: async (ctx) => {
    await openGate(ctx)
    await ctx.route('**/api/invite', (route) => { calls += 1; return answer(route) })
  } }, async ({ page }) => {
    await go(page, '/project/p1/settings')
    const form = page.locator('#invite form')
    if (role === 'foreman') await form.locator('[data-role="foreman"]').click()
    await form.getByLabel(tr(locale, 'invite.name')).fill('Uus Inimene')
    await form.getByLabel(tr(locale, 'invite.email')).fill(EMAIL)
    await form.locator('button[type="submit"]').click()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(400)
    assert.equal(calls, 1, 'one request per tap')
    await check(page, await text(page))
  })
}
const sent = (locale) => tr(locale, 'invite.sent', { email: EMAIL })
const err = (status, error) => (route) => json(route, { error }, status)

test('201: «sent» stays on screen after the list refreshes', () => invite('et', (r) => json(r, { user_id: 'u-new' }, 201), (_p, t) => {
  assert.ok(t.includes(sent('et')))
}))

const CASES = [
  ['invite_failed', 500, 'invite.sendFailed'],
  ['email_unavailable', 409, 'invite.emailTaken'],
  ['company_read_only', 403, 'account.lock.read_only'],
  ['invite_reservation_failed', 500, 'invite.notCreated'],
  ['invite_setup_failed_user_rolled_back', 500, 'invite.setupFailed'],
]
for (const locale of ['et', 'ru', 'en']) {
  test(`${locale}: every refusal has its own words, never «sent»`, async () => {
    for (const [code, status, key] of CASES) {
      await invite(locale, err(status, code), (_p, t) => {
        assert.ok(t.includes(tr(locale, key)), `${code}: no ${key}`)
        assert.ok(!t.includes(sent(locale)), `${code}: claims «sent»`)
      })
    }
  })
}

test('429: the hourly limit is named', () => invite('ru', err(429, 'invite_rate_limit'), (_p, t) => {
  assert.ok(t.includes(tr('ru', 'invite.rateLimit', { count: 20 })))
}))

test('network failure and an HTML 200: outcome unknown, never «sent»', async () => {
  const check = (_p, t) => {
    assert.ok(t.includes(tr('et', 'invite.noAnswer')))
    assert.ok(!t.includes(sent('et')))
  }
  await invite('et', (r) => r.abort('failed'), check)
  await invite('et', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }), check)
})

test('phone: a worker who got no letter can get a link instead; a foreman cannot', async () => {
  await invite('et', err(500, 'invite_failed'), async (page) => {
    assert.ok((await overflowX(page)) <= 0)
    await page.locator('[data-invite-fallback]').click()
    await page.waitForURL('**/project/p1/links')
  }, { device: 'pixel7' })
  await invite('et', err(500, 'invite_failed'), async (page) => {
    assert.equal(await page.locator('[data-invite-fallback]').count(), 0)
  }, { role: 'foreman' })
})
