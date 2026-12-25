import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, go, text, pathOf, tr, scrollAll, overflowX, closeBrowser } from './_setup.mjs'
after(closeBrowser)

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`landing ${device}/${locale}: renders, no page errors, no horizontal scroll`, () => withPage({ device, locale }, async ({ page, errors }) => {
    await go(page, '/')
    await scrollAll(page)
    assert.equal(await page.evaluate(() => document.documentElement.lang), locale)
    assert.ok((await page.locator('h1').first().innerText()).length > 10)
    assert.ok((await overflowX(page)) <= 0, 'horizontal overflow')
    assert.deepEqual(errors, [])
  }))
}

test('landing: login link goes to /login', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/')
  await page.locator('a[href="/login"]').first().click()
  await page.waitForURL('**/login')
  assert.equal(pathOf(page), '/login')
}))

// R3: owner decision 1 (round 2, claude/qa-fix-landing-truth 2d8be48, R1-1): sign-up is closed and every start button
// opens «Request access» (/access) with the form, instead of scrolling to the #start block.
test('landing: hero CTA opens the request-access page with the form', () => withPage({ device: 'pixel7', locale: 'en' }, async ({ page }) => {
  await go(page, '/')
  await page.locator('.hero a[href="/access"]:visible').first().click()
  await page.waitForURL('**/access')
  await page.getByRole('heading', { level: 1, name: 'Request access' }).waitFor()
  assert.ok(await page.locator('#access-name').isVisible())
}))

test('landing: language switch ET -> EN changes copy and stores the choice', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/')
  const before = await page.locator('h1').first().innerText()
  await page.locator('button[lang="en"]').click()
  await page.waitForFunction(() => document.documentElement.lang === 'en')
  assert.notEqual(await page.locator('h1').first().innerText(), before)
  // (no reload check: installFixtures re-seeds buildproof.locale on every load)
  assert.equal(await page.evaluate(() => localStorage.getItem('buildproof.locale')), 'en')
}))

test('landing: demo-object tabs and stage buttons toggle state', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/')
  await page.locator('#tab-flat').scrollIntoViewIfNeeded()
  await page.locator('#tab-flat').click()
  assert.equal(await page.locator('#tab-flat').getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator('#tab-house').getAttribute('aria-selected'), 'false')
  const btn = page.locator('#object-panel button.li').first()
  await btn.click()
  assert.equal(await btn.getAttribute('aria-pressed'), 'true')
}))

// QA-05-5 (R1-38): fixed in claude/qa-fix-perf-a11y (476262b); the todo is removed (R3, the test passes on 48f4d1f).
test('landing: signed-in owner still sees "Sign in" on / (should offer way to the objects)', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/')
  assert.ok(await page.locator('a[href="/dashboard"]').count() > 0, 'no link to /dashboard for a signed-in owner')
}))

// QA-05-2 (R1-1): fixed by owner decision 1 (claude/qa-fix-landing-truth 2d8be48, Codex C14 in 1888c8d): #start leads to
// «Taotle ligipääsu» (/access), whose form sends the request to the server (mail / phone / copy if that fails).
// R3: the old check wanted mailto:/tel: inside #start itself; it now follows the route. The todo is removed.
test('landing: primary CTA end-point offers a contact or sign-up route (not only "Log in")', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/')
  await scrollAll(page)
  const hrefs = await page.$$eval('#start a', (a) => a.map((x) => x.getAttribute('href')))
  assert.ok(hrefs.includes('/access'), `only: ${hrefs}`)
  await page.locator('#start a[href="/access"]').click()
  await page.waitForURL('**/access')
  await page.locator('#access-name').waitFor()
  assert.equal(await page.locator('form.signup button[type="submit"]').count(), 1, 'request form with a send button')
}))

test('landing: dark scheme does not break render', () => withPage({ locale: 'et' }, async ({ page, errors }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await go(page, '/')
  assert.ok((await text(page)).length > 200)
  assert.deepEqual(errors, [])
}))
