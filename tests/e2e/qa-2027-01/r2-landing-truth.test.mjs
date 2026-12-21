// QA 2027-01 R1-1 / R1-4 / R1-5 / R1-32: every start button leads to «Taotle ligipääsu» (/access),
// the request is kept, and the landing promises nothing the product does not have.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-landing-truth.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

async function page({ locale = 'et', device = 'phone' } = {}) {
  const opts = device === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }
  const ctx = await browser.newContext({ ...opts, locale: { et: 'et-EE', en: 'en-US', ru: 'ru-RU' }[locale] })
  await installFixtures(ctx, { as: null, locale })
  const p = await ctx.newPage()
  return { ctx, p }
}

// Promises the product does not keep (R1-4, R1-5) — none may appear anywhere on the landing, FAQ answers included.
const BANNED = {
  et: [/Tõukemärguanne/, /prognoos/i, /Ühe nupuga seadetes/, /meeldetuletus/i, /Korduvad fotod/, /brigadirilt saadud/, /Brigadir saadab/, /Saatke brigadirile/, /„Valmis“ töötavad/, /Pildistatud ja saadetud/, /Pildistatud/, /Tellija näeb seda märkust/],
  en: [/push notification/i, /forecast/i, /one button in the settings/i, /reminder/i, /Repeated photos/, /link from the foreman/, /foreman shares/i, /with the foreman\./, /“Done” buttons/, /Taken and sent/, /sees this note/],
  ru: [/прогноз/i, /одной кнопкой/, /напоминани/i, /Повторные фото/, /выдал бригадир/, /бригадир передаёт/, /Передаёте бригадиру/, /«Готово» работают/, /Снято и отправлено/, /видит эту пометку/],
}

for (const locale of ['et', 'en', 'ru']) {
  test(`R1-4 ${locale}: the landing (FAQ included) has none of the promises the product does not keep`, async () => {
    const { ctx, p } = await page({ locale, device: 'desktop' })
    try {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' })
      await p.locator('#faq').waitFor()
      const all = await p.evaluate(() => document.body.textContent ?? '')
      for (const re of BANNED[locale]) assert.doesNotMatch(all, re)
    } finally { await ctx.close() }
  })
}

for (const device of ['phone', 'desktop']) {
  test(`R1-1 ${device}: «Alusta — 30 päeva tasuta» opens the request-access screen`, async () => {
    const { ctx, p } = await page({ device })
    try {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' })
      await p.locator('.hero').getByRole('link', { name: /^Alusta/ }).click()
      await p.waitForURL('**/access')
      await p.getByRole('heading', { level: 1, name: 'Ligipääsu taotlus' }).waitFor({ timeout: 10000 })
      assert.ok(await p.getByLabel('Nimi').isVisible())
      // the request form sits on the first screen: no long scroll to a far-away block (R1-32)
      const box = await p.getByLabel('Nimi').boundingBox()
      assert.ok(box && box.y < 1400, `name field at y=${box?.y}`)
    } finally { await ctx.close() }
  })
}

test('R1-1: the request needs a name and a contact, is kept after reload and can be copied', async () => {
  const { ctx, p } = await page()
  try {
    await p.goto(BASE + '/access', { waitUntil: 'networkidle' })
    await p.getByRole('button', { name: 'Koosta taotlus' }).click()
    assert.match(await p.locator('#access-note').textContent(), /nimi ja telefon või e-post/)
    await p.getByLabel('Nimi').fill('Mart Sepp')
    await p.getByLabel('Firma').fill('Sepp Ehitus OÜ')
    await p.getByLabel('Telefon').fill('+372 5123 4567')
    await p.getByText('2–3', { exact: true }).click()
    await p.getByRole('button', { name: 'Koosta taotlus' }).click()
    await p.getByRole('heading', { name: 'Taotlus on valmis' }).waitFor()
    await p.reload({ waitUntil: 'networkidle' })
    const text = await p.locator('.reqtext').textContent()
    assert.match(text, /Mart Sepp/)
    assert.match(text, /Sepp Ehitus OÜ/)
    assert.match(text, /\+372 5123 4567/)
    assert.match(text, /2–3/)
    assert.ok(await p.getByRole('button', { name: 'Kopeeri taotluse tekst' }).isVisible())
  } finally { await ctx.close() }
})

test('R1-1: the login screen offers «Taotle ligipääsu» while sign-up is closed', async () => {
  const { ctx, p } = await page()
  try {
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
    await p.getByRole('link', { name: 'Taotle ligipääsu' }).click()
    await p.waitForURL('**/access')
  } finally { await ctx.close() }
})
