// QA 2027-01 round 4 · readonly-ui: a read-only firm (trial over) cannot start changes the server will refuse.
// R3-9 «Add to site» on the overview sent POST project_access in read-only; now the button is gone and the
// reason is shown. «What the client sees» toggles are off with the reason (billing guard 030 refuses them).
// The worker's «Today» still takes reports (kept on the phone) and says where they wait.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-readonly-ui.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, tr, withPage } from './_setup.mjs'

after(closeBrowser)

const readOnly = (ctx) => ctx.route('**/rest/v1/rpc/current_company_can_write', (r) => json(r, false))
/** Every write the overview / links page could send (project_access insert, visibility POST). */
async function recordWrites(ctx) {
  const writes = []
  await ctx.route('**/rest/v1/project_access**', (r) => { if (r.request().method() !== 'GET') writes.push(r.request().url()); return r.fallback() })
  await ctx.route('**/api/client-visibility', (r) => { writes.push('client-visibility'); return r.fallback() })
  return writes
}

for (const desktop of [true, false]) {
  test(`R3-9: overview (${desktop ? 'desktop' : 'phone'}) in read-only has no «Add to site», says why`, () => withPage({ locale: 'en', as: 'gc', extended: true, device: desktop ? 'desktop' : 'pixel7',
    setup: async (ctx) => { await readOnly(ctx); ctx.writes = await recordWrites(ctx) } }, async ({ ctx, page }) => {
    await go(page, '/project/p1')
    await page.locator('[data-read-only]').waitFor()
    const people = page.locator('[data-block="people"]')
    await people.waitFor({ timeout: 10000 })
    await people.locator('[data-write-lock="read_only"]').waitFor()
    assert.equal(await people.getByRole('button', { name: new RegExp(tr('en', 'known.add')) }).count(), 0, 'no add button')
    assert.equal(await people.locator('button').count(), 0)
    assert.deepEqual(ctx.writes, [])
  }))
}

test('R3-9: overview with write access still offers «Add to site»', () => withPage({ locale: 'en', as: 'gc', extended: true }, async ({ page }) => {
  await go(page, '/project/p1')
  const people = page.locator('[data-block="people"]')
  await people.waitFor({ timeout: 10000 })
  assert.ok(await people.getByRole('button', { name: new RegExp(tr('en', 'known.add')) }).first().isVisible())
  assert.equal(await people.locator('[data-write-lock]').count(), 0)
}))

test('read-only: «What the client sees» toggles are off and say why', () => withPage({ locale: 'et', as: 'gc', owner: {},
  setup: async (ctx) => { await readOnly(ctx); ctx.writes = await recordWrites(ctx) } }, async ({ ctx, page }) => {
  await go(page, '/project/p1/links')
  const vis = page.locator('[data-client-visibility]')
  await vis.locator('[data-write-lock="read_only"]').waitFor({ timeout: 10000 })
  const boxes = vis.locator('input[type="checkbox"]')
  await boxes.first().waitFor()
  const n = await boxes.count()
  assert.ok(n > 0)
  for (let i = 0; i < n; i++) assert.ok(await boxes.nth(i).isDisabled(), `checkbox ${i} is off`)
  assert.deepEqual(ctx.writes, [])
}))

test('read-only: the worker\'s «Today» still takes a report and says it waits on the phone', () => withPage({ locale: 'ru', as: 'w1',
  setup: readOnly }, async ({ page }) => {
  await go(page, '/project/p1/today')
  const note = page.locator('[data-write-lock="read_only"]')
  await note.waitFor({ timeout: 10000 })
  assert.equal((await note.innerText()).trim(), tr('ru', 'today.readOnlyNote'))
  assert.ok(await page.getByRole('button', { name: tr('ru', 'today.report') }).isEnabled())
}))
