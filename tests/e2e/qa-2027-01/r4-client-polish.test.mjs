// QA 2027-01 round 4 · client-polish:
// R1-41 /c shows when the stage photos were taken (list and viewer);
// R3-17 the summary no longer says «keskmine valmidus» for the weighted figure (decision 4): plain words in ET/EN/RU;
// R1-18 creating a client link while every stage is hidden says so and takes the owner to «What the client sees».
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-client-polish.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, pub, tr, withPage, CLIENT_TOKEN } from './_setup.mjs'

after(closeBrowser)

const TAKEN = '2026-12-12T09:30:00Z'
const withTaken = () => ({
  ...pub.CLIENT,
  overall_confirmed_percent: 62,
  stages: pub.CLIENT.stages.map((s) => ({ ...s, photos: s.photos.map((p) => ({ ...p, taken_at: TAKEN })) })),
})

for (const locale of ['et', 'en', 'ru']) {
  test(`R1-41 + R3-17 (${locale}): photo date under the stage and in the viewer; summary in plain words`, () => withPage({ locale, links: {},
    setup: (ctx) => ctx.route('**/api/client-view', (r) => json(r, withTaken())) }, async ({ page }) => {
    await go(page, `/c#t=${CLIENT_TOKEN}`)
    const dates = page.locator('[data-client-photo-date]')
    await dates.first().waitFor({ timeout: 10000 })
    const line = (await dates.first().innerText()).trim()
    assert.ok(line.startsWith(tr(locale, 'clientView.photosTaken', { date: '' }).trim()), line)
    assert.match(line, /12/)
    assert.equal(await dates.count(), 1, 'only the stage with a shown photo gets a date')
    const summary = await page.locator('[data-client-summary]').innerText()
    assert.doesNotMatch(summary, /keskmine|average|средн/i)
    assert.ok(summary.includes('62'))
    assert.ok(summary.includes(tr(locale, 'clientView.summary.weighted')))
    await page.locator('[data-client-stages] img').first().click()
    const viewer = page.getByRole('dialog')
    await viewer.waitFor()
    assert.ok((await viewer.innerText()).includes(line), 'the viewer caption carries the date too')
  }))
}

test('R1-41: a photo without a shooting date shows no empty date line', () => withPage({ locale: 'et', links: {} }, async ({ page }) => {
  await go(page, `/c#t=${CLIENT_TOKEN}`)
  await page.locator('[data-client-stages]').waitFor({ timeout: 10000 })
  assert.equal(await page.locator('[data-client-photo-date]').count(), 0)
}))

test('R1-18: every stage hidden → the create form says so and «Open stages to the client» leads to the toggles', () => withPage({ locale: 'en', as: 'gc', owner: { empty: true } }, async ({ page }) => {
  await go(page, '/project/p1/links')
  await page.getByRole('button', { name: 'Create a client link' }).click()
  const form = page.locator('[data-sheet="create-client-link"]')
  const warning = form.locator('[data-client-empty-warning]')
  await warning.waitFor({ timeout: 10000 })
  assert.match(await warning.innerText(), /empty page/)
  await warning.getByRole('button', { name: tr('en', 'links.client.openStages') }).click()
  await form.waitFor({ state: 'detached', timeout: 5000 }).catch(() => form.waitFor({ state: 'hidden', timeout: 5000 }))
  await page.waitForFunction(() => document.activeElement?.id === 'client-visibility-title', null, { timeout: 5000 })
  const box = await page.locator('#client-visibility-title').boundingBox()
  assert.ok(box && box.y >= 0 && box.y < 900, `visibility heading in view (y=${box?.y})`)
}))
