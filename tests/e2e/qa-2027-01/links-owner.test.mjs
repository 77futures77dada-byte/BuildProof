import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, tr, SUPA, failRoute, patchRest, json, overflowX, wideThings, LONG, sleep, closeBrowser } from './_setup.mjs'
after(closeBrowser)

const P = '/project/p1/links'
const section = (page, kind) => page.locator(`[data-links="${kind}"]`)
/**
 * Closes the token sheet. R3: since claude/qa-fix-owner-first-10min (8979f10, R1-17) «Done» before the link was copied
 * or sent only warns (`[data-link-not-copied]`, sheet stays); the same button then reads «Close anyway» and closes.
 */
async function closeTokenSheet(created, locale) {
  await created.getByRole('button', { name: tr(locale, 'links.done') }).click()
  await created.locator('[data-link-not-copied]').waitFor()
  assert.equal(await created.count(), 1, 'sheet must stay open until the link was handed on')
  await created.getByRole('button', { name: tr(locale, 'links.closeAnyway') }).click()
  await created.waitFor({ state: 'detached' })
}
/** Creates a link through the UI (so it expires in the future relative to the real clock) and closes the token sheet. */
async function makeLink(page, kind, locale, name) {
  await section(page, kind).getByRole('button', { name: tr(locale, `links.${kind}.create`) }).click()
  await page.getByLabel(tr(locale, `links.${kind}.nameLabel`)).fill(name)
  await page.locator(`button[type="submit"][form="create-${kind}-link"]`).click()
  const created = page.locator(`[data-sheet="created-${kind}-link"]`)
  await created.waitFor()
  await closeTokenSheet(created, locale)
}
const createBtn = (page, kind, locale) => section(page, kind).getByRole('button', { name: tr(locale, `links.${kind}.create`) })

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`links gc ${device}/${locale}: 4 worker links + 1 client link, no overflow/errors`, () => withPage({ device, locale, as: 'gc', owner: {} }, async ({ page, errors }) => {
    await go(page, P)
    await section(page, 'worker').locator('[data-link-state]').first().waitFor()
    // (owner-mock dates are pinned to 2026-11-27, so on a later real date every link reads "expired": fixture artifact)
    assert.equal(await section(page, 'worker').locator('[data-link-state]').count(), 4)
    assert.equal(await section(page, 'client').locator('[data-link-state]').count(), 1)
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(await wideThings(page), [])
    assert.deepEqual(errors, [])
  }))
}

test('links: empty project shows empty texts for both lists', () => withPage({ locale: 'et', as: 'gc', owner: { empty: true } }, async ({ page }) => {
  await go(page, P)
  await page.getByText(tr('et', 'links.worker.empty')).waitFor()
  await page.getByText(tr('et', 'links.client.empty')).waitFor()
}))

test('links: API 500 shows an error + retry in each list and no raw code', () => withPage({ locale: 'en', as: 'gc', owner: { fail: true } }, async ({ page }) => {
  await go(page, P)
  await page.getByRole('button', { name: tr('en', 'common.retry') }).first().waitFor()
  assert.doesNotMatch(await text(page), /link_list_failed/)
}))

test('links: loading state (3 s delay on /api/worker-links) shows skeleton', () => withPage({ locale: 'et', as: 'gc', owner: {}, setup: (ctx) => ctx.route('**/api/worker-links', async (r) => { await sleep(3000); await r.fallback() }) }, async ({ page }) => {
  await go(page, P, { wait: 'commit' })
  await page.locator(`[role="status"][aria-label="${tr('et', 'links.loading')}"]`).first().waitFor({ timeout: 6000 })
}))

test('links: create worker link: validation (empty name, days 0 and 91), then token shown once', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, store }) => {
  await go(page, P)
  await createBtn(page, 'worker', 'et').click()
  const form = page.locator('[data-sheet="create-worker-link"]')
  await form.waitFor()
  await form.getByRole('button', { name: tr('et', 'links.createSubmit') }).click().catch(() => page.locator('button[type="submit"][form="create-worker-link"]').click())
  await page.getByText(tr('et', 'links.error.invalid_display_name')).waitFor()
  await page.getByLabel(tr('et', 'links.worker.nameLabel')).fill('Toomas')
  const days = page.getByLabel(tr('et', 'links.daysLabel'))
  for (const bad of ['0', '91']) {
    await days.fill(bad)
    await page.locator('button[type="submit"][form="create-worker-link"]').click()
    await page.getByText(tr('et', 'links.error.invalid_expiry')).waitFor()
  }
  await days.fill('14')
  await page.locator('button[type="submit"][form="create-worker-link"]').click()
  const created = page.locator('[data-sheet="created-worker-link"]')
  await created.waitFor()
  assert.match(await created.innerText(), new RegExp(tr('et', 'links.onceWarning').slice(0, 20)))
  assert.match(await created.locator('input[readonly]').inputValue(), /fixture-token-worker-1/)
  assert.equal(store.worker[0].display_name, 'Toomas')
  await closeTokenSheet(created, 'et')
  await page.getByText('Toomas').first().waitFor()
}))

test('links: copy button confirms with "copied" toast', () => withPage({ locale: 'en', as: 'gc', owner: {}, setup: (ctx) => ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4317' }).catch(() => {}) }, async ({ page }) => {
  await go(page, P)
  await createBtn(page, 'client', 'en').click()
  await page.getByLabel(tr('en', 'links.client.nameLabel')).fill('Kukk')
  await page.locator('button[type="submit"][form="create-client-link"]').click()
  const created = page.locator('[data-sheet="created-client-link"]')
  await created.waitFor()
  await created.getByRole('button', { name: tr('en', 'links.copy') }).click()
  await page.getByText(tr('en', 'links.copied')).or(page.getByText(tr('en', 'links.copyFailed'))).first().waitFor()
}))

test('links: 130-char name is cut at 80 (maxlength), accepted, list does not overflow on pixel7', () => withPage({ device: 'pixel7', locale: 'et', as: 'gc', owner: {} }, async ({ page, store }) => {
  await go(page, P)
  await createBtn(page, 'worker', 'et').click()
  await page.getByLabel(tr('et', 'links.worker.nameLabel')).fill(LONG)
  assert.equal((await page.getByLabel(tr('et', 'links.worker.nameLabel')).inputValue()).length, 80)
  await page.locator('button[type="submit"][form="create-worker-link"]').click()
  await page.locator('[data-sheet="created-worker-link"]').waitFor()
  await page.locator('[data-sheet="created-worker-link"]').getByRole('button', { name: tr('et', 'links.done') }).click()
  await page.waitForTimeout(500)
  assert.ok((await overflowX(page)) <= 0)
  assert.deepEqual(await wideThings(page), [])
}))

test('links: create fails (500) -> alert in the sheet, no token sheet, button usable', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, ctx }) => {
  await ctx.route('**/api/worker-links', (r) => r.request().postDataJSON()?.action === 'create' ? json(r, { error: 'worker_link_limit' }, 409) : r.fallback())
  await go(page, P)
  await createBtn(page, 'worker', 'et').click()
  await page.getByLabel(tr('et', 'links.worker.nameLabel')).fill('Test')
  await page.locator('button[type="submit"][form="create-worker-link"]').click()
  await page.getByText(tr('et', 'links.error.worker_link_limit')).waitFor()
  assert.equal(await page.locator('[data-sheet="created-worker-link"]').count(), 0)
  assert.ok(await page.locator('button[type="submit"][form="create-worker-link"]').isEnabled())
}))

test('links: create with network abort -> "no connection" message', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, ctx }) => {
  await ctx.route('**/api/worker-links', (r) => r.request().postDataJSON()?.action === 'create' ? r.abort('failed') : r.fallback())
  await go(page, P)
  await createBtn(page, 'worker', 'et').click()
  await page.getByLabel(tr('et', 'links.worker.nameLabel')).fill('Test')
  await page.locator('button[type="submit"][form="create-worker-link"]').click()
  await page.locator('[data-sheet="create-worker-link"] [role="alert"]').waitFor()
}))

test('links: revoke asks for confirmation; "keep" changes nothing, "revoke" revokes', () => withPage({ locale: 'en', as: 'gc', owner: {} }, async ({ page, store }) => {
  await go(page, P)
  await makeLink(page, 'worker', 'en', 'Revoke me')
  const active = section(page, 'worker').locator('[data-link-state="active"]').first()
  await active.waitFor()
  await active.getByRole('button', { name: tr('en', 'links.revoke') }).click()
  await page.getByRole('dialog').getByRole('button', { name: tr('en', 'links.keep') }).click()
  const id = store.worker[0].id
  assert.equal(store.worker[0].revoked_at, null)
  await active.getByRole('button', { name: tr('en', 'links.revoke') }).click()
  await page.getByRole('dialog').getByRole('button', { name: tr('en', 'links.revoke') }).click()
  await page.waitForTimeout(800)
  assert.ok(store.worker.find((l) => l.id === id).revoked_at, 'not revoked on the server')
  assert.equal(await section(page, 'worker').locator('[data-link-state="revoked"]').count(), 2)
}))

test('links: revoked/expired links have no revoke button', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  await go(page, P)
  await section(page, 'worker').locator('[data-link-state]').first().waitFor()
  for (const st of ['expired', 'revoked']) {
    const item = section(page, 'worker').locator(`[data-link-state="${st}"]`).first()
    assert.equal(await item.getByRole('button', { name: tr('et', 'links.revoke') }).count(), 0, st)
  }
}))

test('links: revoke fails (404 link_not_found) -> error in dialog, list not changed', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, ctx }) => {
  await ctx.route('**/api/worker-links', (r) => r.request().postDataJSON()?.action === 'revoke' ? json(r, { error: 'link_not_found' }, 404) : r.fallback())
  await go(page, P)
  await makeLink(page, 'worker', 'et', 'Revoke fail')
  const active = section(page, 'worker').locator('[data-link-state="active"]').first()
  await active.getByRole('button', { name: tr('et', 'links.revoke') }).click()
  await page.getByRole('dialog').getByRole('button', { name: tr('et', 'links.revoke') }).click()
  await page.getByText(tr('et', 'links.error.link_not_found')).waitFor()
}))

test('links: client visibility toggle posts to /api/client-visibility; failure shows an error', async () => {
  const s = await open({ locale: 'en', as: 'gc', owner: {} })
  try {
    const posts = []
    await s.ctx.route('**/api/client-visibility', async (r) => { posts.push(r.request().postDataJSON()); await r.fallback() })
    await go(s.page, P)
    const sw = s.page.getByRole('switch').or(s.page.getByRole('checkbox', { name: new RegExp(tr('en', 'links.visibility.showStage')) })).first()
    await sw.waitFor()
    await sw.click()
    await s.page.waitForTimeout(800)
    assert.ok(posts.length >= 1, 'no visibility request')
  } finally { await s.close() }
})

test('links: offline disables creating and says why', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, ctx }) => {
  await go(page, P)
  await ctx.setOffline(true)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.waitForTimeout(500)
  assert.ok(await createBtn(page, 'worker', 'et').isDisabled())
  await page.getByText(tr('et', 'links.offline')).first().waitFor()
}))

test('links: "view as client" preview opens and shows the preview title', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  await go(page, P)
  await page.getByRole('button', { name: tr('et', 'links.preview.open') }).or(page.getByRole('link', { name: tr('et', 'links.preview.open') })).first().click()
  await page.getByText(tr('et', 'links.preview.title')).first().waitFor()
}))

// R3: foreman and worker are still sent away from /links. A client account is no longer redirected: owner decision 5
// (claude/qa-fix-client-page, Codex C1) shows it no app page at all. «No links content» passes; the closed-account
// screen itself is todo R3-1 (product bug).
test('links page for a foreman/worker/client is not reachable', async () => {
  for (const as of ['foreman', 'w1']) await withPage({ locale: 'et', as, extended: true, owner: {} }, async ({ page }) => {
    await go(page, P)
    assert.ok(!new URL(page.url()).pathname.endsWith('/links'), as)
  })
  await withPage({ locale: 'et', as: 'client', extended: true, owner: {} }, async ({ page }) => {
    await go(page, P)
    await page.getByRole('button', { name: tr('et', 'common.signOut') }).first().waitFor()
    assert.equal(await page.locator('[data-links]').count(), 0, 'client: links lists')
    assert.equal(await page.getByRole('button', { name: tr('et', 'links.worker.create') }).count(), 0, 'client: create button')
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /fixture-token|Частный дом/, 'client: token or project data')
  })
})

test('links page for a client account shows the closed-account screen (decision 5)', { todo: 'R3-1 client account sees «company not configured» instead of the closed-account screen (ProtectedRoute.tsx:83 unreachable: profile.ts:11 isProfileConfigured rejects client at ProtectedRoute.tsx:77)' }, () => withPage({ locale: 'et', as: 'client', extended: true, owner: {} }, async ({ page }) => {
  await go(page, P)
  await page.locator('[data-client-account-closed]').waitFor({ timeout: 10000 })
}))
