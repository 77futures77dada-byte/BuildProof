// QA 2027-01 round 4 · contractor-contact: the owner sets the firm's published phone and e-mail in the
// project «Settings» tab (RPC set_contractor_contact, migration 021); the client sees them on /c as tel:/mailto:.
// Current values come from the owner preview (POST /api/client-view → contractor_contact).
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-contractor-contact.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, pub, tr, withPage, CLIENT_TOKEN } from './_setup.mjs'

after(closeBrowser)

const READ_ONLY = { status: 'read_only', days_remaining: 0, trial_ends_at: '2026-12-01T21:59:00Z', object_limit: 10 }

/** Owner preview answers with the stored contact; the RPC records every save and updates the store. */
async function contactMocks(ctx, stored = { phone: null, email: null }, rpcAnswer = null) {
  const calls = []
  await ctx.route('**/api/client-view', (r) => json(r, { project_name: 'p1', disclaimer: '', stages: [],
    contractor_contact: { company_name: 'Tamm Ehitus OÜ', name: 'Andres Tamm', ...stored } }))
  await ctx.route('**/rest/v1/rpc/set_contractor_contact', (r) => {
    const body = JSON.parse(r.request().postData() ?? '{}')
    calls.push(body)
    if (rpcAnswer) return json(r, rpcAnswer.body, rpcAnswer.status)
    stored.phone = body.p_phone || null
    stored.email = body.p_email || null
    return r.fulfill({ status: 204, body: '' })
  })
  return calls
}

const card = (page) => page.locator('[data-contractor-contact]')

test('settings: the owner sees the current contact, changes it and saves through set_contractor_contact', () => withPage({ locale: 'et', as: 'gc', owner: {},
  setup: async (ctx) => { ctx.calls = await contactMocks(ctx, { phone: '+372 5555 1234', email: null }) } }, async ({ ctx, page }) => {
  await go(page, '/project/p1/settings')
  const c = card(page)
  await c.waitFor()
  assert.match(await c.innerText(), new RegExp(tr('et', 'settings.contact.title')))
  const phone = c.getByLabel(tr('et', 'settings.contact.phone'))
  const email = c.getByLabel(tr('et', 'settings.contact.email'))
  assert.equal(await phone.inputValue(), '+372 5555 1234', 'current phone is filled in')
  assert.equal(await email.inputValue(), '')
  const save = c.getByRole('button', { name: tr('et', 'common.save') })
  assert.ok(await save.isDisabled(), 'nothing to save before a change')
  await phone.fill('+372 5646 9689')
  await email.fill(' info@tammehitus.ee ')
  await save.click()
  await c.locator('[data-contractor-contact-saved]').waitFor()
  assert.deepEqual(ctx.calls, [{ p_phone: '+372 5646 9689', p_email: 'info@tammehitus.ee' }])
  assert.equal(await email.inputValue(), 'info@tammehitus.ee')
  assert.ok(await save.isDisabled(), 'saved values are the new baseline')
}))

test('settings: a wrong phone or e-mail is explained and not sent', () => withPage({ locale: 'ru', as: 'gc', owner: {},
  setup: async (ctx) => { ctx.calls = await contactMocks(ctx) } }, async ({ ctx, page }) => {
  await go(page, '/project/p1/settings')
  const c = card(page)
  await c.waitFor()
  assert.ok(await c.locator('[data-contractor-contact-empty]').isVisible(), 'no contact yet: says what the client sees')
  await c.getByLabel(tr('ru', 'settings.contact.phone')).fill('позвоните')
  await c.getByLabel(tr('ru', 'settings.contact.email')).fill('info@firma')
  await c.getByRole('button', { name: tr('ru', 'common.save') }).click()
  const text = await c.innerText()
  assert.ok(text.includes(tr('ru', 'settings.contact.phoneInvalid')))
  assert.ok(text.includes(tr('ru', 'settings.contact.emailInvalid')))
  assert.equal(ctx.calls.length, 0)
}))

test('settings: a read-only firm cannot change the contact and is told why', () => withPage({ locale: 'en', as: 'gc', owner: {},
  setup: async (ctx) => {
    ctx.calls = await contactMocks(ctx, { phone: '+372 5555 1234', email: 'info@firm.ee' })
    await ctx.route('**/rest/v1/rpc/billing_account_status', (r) => json(r, READ_ONLY))
  } }, async ({ ctx, page }) => {
  await go(page, '/project/p1/settings')
  const c = card(page)
  await c.getByLabel(tr('en', 'settings.contact.phone')).waitFor()
  await page.waitForTimeout(300)
  assert.ok(await c.getByLabel(tr('en', 'settings.contact.phone')).isDisabled())
  assert.ok(await c.getByLabel(tr('en', 'settings.contact.email')).isDisabled())
  assert.ok(await c.getByRole('button', { name: tr('en', 'common.save') }).isDisabled())
  assert.ok(await c.locator('[data-write-lock="read_only"]').isVisible())
  assert.equal(ctx.calls.length, 0)
}))

test('settings: the server refusing the save (read-only) is shown, values stay in the form', () => withPage({ locale: 'et', as: 'gc', owner: {},
  setup: async (ctx) => { ctx.calls = await contactMocks(ctx, { phone: null, email: null }, { status: 400, body: { code: 'P0001', message: 'company_read_only' } }) } }, async ({ ctx, page }) => {
  await go(page, '/project/p1/settings')
  const c = card(page)
  await c.getByLabel(tr('et', 'settings.contact.phone')).fill('+372 5646 9689')
  await c.getByRole('button', { name: tr('et', 'common.save') }).click()
  await c.getByRole('alert').waitFor()
  assert.ok((await c.innerText()).includes(tr('et', 'account.error.company_read_only')))
  assert.equal(await c.getByLabel(tr('et', 'settings.contact.phone')).inputValue(), '+372 5646 9689')
  assert.equal(ctx.calls.length, 1)
}))

test('/c: the published phone and e-mail are tap-to-call and tap-to-write links', () => withPage({ locale: 'et', links: {},
  setup: (ctx) => ctx.route('**/api/client-view', (r) => json(r, { ...pub.CLIENT,
    contractor_contact: { company_name: 'Tamm Ehitus OÜ', name: 'Andres Tamm', phone: '+372 5646 9689', email: 'info@tammehitus.ee' } })) }, async ({ page }) => {
  await go(page, `/c#t=${CLIENT_TOKEN}`)
  const block = page.locator('[data-client-contact]')
  await block.waitFor()
  assert.equal(await block.locator('[data-client-phone]').getAttribute('href'), 'tel:+37256469689')
  assert.equal(await block.locator('[data-client-email]').getAttribute('href'), 'mailto:info@tammehitus.ee')
  assert.match(await block.innerText(), /\+372 5646 9689[\s\S]*info@tammehitus\.ee/)
}))
