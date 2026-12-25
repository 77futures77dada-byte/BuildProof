// QA 2027-01 round 4 · R3-1: a retired client account sees the «account closed» screen (owner decision 5),
// never «company not configured». Two ways a client arrives:
//  1. the profile row is readable and says role=client (fixture `as: 'client'`);
//  2. production since migration 016: the client's own row is hidden, so the app sees no profile, tries onboarding,
//     and create_company_and_profile answers registration_closed (023).
// Any other onboarding failure still shows «company not configured» with «Check again».
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-r3-1.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, text, tr, withPage } from './_setup.mjs'

after(closeBrowser)

const closed = (locale) => tr(locale, 'auth.clientAccountClosed')
const notConfigured = /Ettevõtet ei seadistatud|Company not set up|Компания не настро/i

for (const path of ['/dashboard', '/project/p1', '/tariff']) {
  test(`R3-1: readable client profile on ${path} → account closed, sign-out offered, no app data`, () => withPage({ locale: 'et', as: 'client', extended: true }, async ({ page, errors }) => {
    await go(page, path)
    await page.locator('[data-client-account-closed]').waitFor({ timeout: 15000 })
    const t = await text(page)
    assert.ok(t.includes(closed('et')))
    assert.doesNotMatch(t, notConfigured)
    assert.ok(await page.getByRole('button', { name: tr('et', 'common.signOut') }).isVisible())
    assert.doesNotMatch(t, /Etapid|Probleemid|Uus objekt/)
    assert.deepEqual(errors, [])
  }))
}

test('R3-1: hidden profile + registration_closed (production since 016) → account closed, not «company not configured»', () => withPage({ locale: 'ru', as: 'nocompany',
  setup: (ctx) => ctx.route('**/rest/v1/rpc/create_company_and_profile', (r) => json(r, { code: 'P0001', message: 'registration_closed', details: null, hint: null }, 400)) }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.locator('[data-client-account-closed]').waitFor({ timeout: 15000 })
  const t = await text(page)
  assert.ok(t.includes(closed('ru')))
  assert.doesNotMatch(t, notConfigured)
  assert.equal(await page.getByRole('button', { name: /Проверить снова/ }).count(), 0, 'no pointless retry')
}))

test('R3-1: any other onboarding failure still says «company not configured» with a retry', () => withPage({ locale: 'et', as: 'nocompany',
  setup: (ctx) => ctx.route('**/rest/v1/rpc/create_company_and_profile', (r) => json(r, { message: 'boom' }, 500)) }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: /Kontrolli uuesti/ }).waitFor({ timeout: 15000 })
  assert.equal(await page.locator('[data-client-account-closed]').count(), 0)
}))
