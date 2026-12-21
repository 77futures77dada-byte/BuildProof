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

test('landing: hero CTA scrolls to #start section', () => withPage({ device: 'pixel7', locale: 'en' }, async ({ page }) => {
  await go(page, '/')
  await page.locator('a[href="#start"]:visible').first().click()
  await page.waitForTimeout(900)
  assert.ok(page.url().endsWith('#start') || (await page.locator('#start').boundingBox()).y < 400)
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

test('landing: signed-in owner still sees "Sign in" on / (should offer way to the objects)', { todo: 'QA-05-5 landing ignores an existing session' }, () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/')
  assert.ok(await page.locator('a[href="/dashboard"]').count() > 0, 'no link to /dashboard for a signed-in owner')
}))

test('landing: primary CTA end-point offers a contact or sign-up route (not only "Log in")', { todo: 'QA-05-2 #start section is a dead end: no contact/sign-up' }, () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/')
  await scrollAll(page)
  const hrefs = await page.$$eval('#start a', (a) => a.map((x) => x.getAttribute('href')))
  assert.ok(hrefs.some((h) => /^(mailto:|tel:|https?:)/.test(h ?? '')), `only: ${hrefs}`)
}))

test('landing: dark scheme does not break render', () => withPage({ locale: 'et' }, async ({ page, errors }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await go(page, '/')
  assert.ok((await text(page)).length > 200)
  assert.deepEqual(errors, [])
}))
