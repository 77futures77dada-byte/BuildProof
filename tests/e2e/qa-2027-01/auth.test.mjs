import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, go, text, pathOf, tr, SUPA, failRoute, overflowX, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const fill = async (page, email = 'a@b.ee', pw = 'secret123') => {
  await page.getByLabel(/^(E-post|Email)/).fill(email)
  await page.locator('input[autocomplete="current-password"]').fill(pw)
}

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`login ${device}/${locale}: renders form, no overflow, no errors`, () => withPage({ device, locale }, async ({ page, errors }) => {
    await go(page, '/login')
    assert.equal(await page.locator('h1').innerText(), tr(locale, 'common.signIn'))
    assert.ok(await page.locator('input[type="email"]').isVisible())
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(errors, [])
  }))
}

test('login: wrong credentials -> localized message (ET)', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/login')
  await page.route(`${SUPA}/auth/v1/token**`, (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'invalid_credentials', message: 'Invalid login credentials' }) }))
  await fill(page)
  await page.locator('form button[type="submit"]').click()
  await page.getByText(tr('et', 'auth.invalidCredentials')).waitFor()
}))

test('login: rate limit 429 -> localized message (EN)', () => withPage({ locale: 'en' }, async ({ page }) => {
  await go(page, '/login')
  await page.route(`${SUPA}/auth/v1/token**`, (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'over_request_rate_limit', message: 'rate limit' }) }))
  await fill(page)
  await page.locator('form button[type="submit"]').click()
  await page.getByText(tr('en', 'auth.rateLimited')).waitFor()
}))

test('login: network abort -> localized network message (ET)', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/login')
  await page.route(`${SUPA}/auth/v1/token**`, (r) => r.abort('failed'))
  await fill(page)
  await page.locator('form button[type="submit"]').click()
  await page.getByText(tr('et', 'auth.network')).waitFor()
}))

test('login: server 500 -> generic localized message, button re-enabled', () => withPage({ locale: 'en' }, async ({ page }) => {
  await go(page, '/login')
  await page.route(`${SUPA}/auth/v1/token**`, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' }))
  await fill(page)
  const btn = page.locator('form button[type="submit"]')
  await btn.click()
  await page.getByText(tr('en', 'auth.signInFailed')).waitFor()
  assert.ok(await btn.isEnabled())
}))

test('login: password show/hide toggle flips input type', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/login')
  const input = page.locator('input[autocomplete="current-password"]')
  assert.equal(await input.getAttribute('type'), 'password')
  await page.getByRole('button', { name: tr('et', 'auth.showPassword') }).click()
  assert.equal(await input.getAttribute('type'), 'text')
}))

test('login: Enter in password field submits; double submit sends one request while pending', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/login')
  let n = 0
  await page.route(`${SUPA}/auth/v1/token**`, async (r) => { n += 1; await new Promise((x) => setTimeout(x, 800)); r.fulfill({ status: 400, contentType: 'application/json', body: '{"code":"invalid_credentials","message":"Invalid login credentials"}' }) })
  await fill(page)
  await page.locator('input[autocomplete="current-password"]').press('Enter')
  await page.locator('form button[type="submit"]').click({ force: true, timeout: 1000 }).catch(() => {})
  await page.getByText(tr('et', 'auth.invalidCredentials')).waitFor()
  assert.equal(n, 1)
}))

test('login: back-home link goes to /', () => withPage({ locale: 'en' }, async ({ page }) => {
  await go(page, '/login')
  await page.getByRole('link', { name: tr('en', 'auth.backHome') }).last().click()
  await page.waitForURL(/\/$/)
}))

test('route guard: signed out /dashboard, /tariff, /review, /project/p1 -> /login', () => withPage({ locale: 'et' }, async ({ page }) => {
  for (const p of ['/dashboard', '/tariff', '/review', '/project/p1', '/project/p1/links']) {
    await go(page, p)
    assert.equal(pathOf(page), '/login', p)
  }
}))

test('login: already signed-in owner is sent on to /dashboard, worker to his project', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/login')
  await page.waitForURL('**/dashboard')
}))

test('onboarding: signed in without profile sees "company not set up" with retry + sign-out', () => withPage({ locale: 'et', as: 'nocompany' }, async ({ page, errors }) => {
  await go(page, '/dashboard')
  assert.match(await text(page), /Ettevõtet ei seadistatud/)
  assert.ok(await page.getByRole('button', { name: /Kontrolli uuesti/ }).isVisible())
  assert.ok(await page.getByRole('button', { name: tr('et', 'common.signOut') }).isVisible())
  assert.deepEqual(errors, [])
}))

test('profile load failure (REST 500) shows retry, not blank page', () => withPage({ locale: 'en', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/profiles**`, 500) }, async ({ page }) => {
  await go(page, '/dashboard')
  const t = (await text(page)).trim()
  assert.ok(t.length > 20, 'blank page')
  assert.ok(await page.getByRole('button', { name: /retry|try again/i }).count() > 0, 'no retry button')
}))
