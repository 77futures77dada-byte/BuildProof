// QA 2027-01 round 4 · legal-founder: the seller and contacts from src/config/legal.ts / founder.ts are real
// everywhere a firm looks for them: /kontakt, the legal texts, the /access fallback, the read-only banner
// («Jätkamiseks võtke ühendust»), the FAQ «Kirjutage meile», the landing footer and the founder block.
// No legal entity yet: no registry code / VAT number is shown at all (not even «lisamata»). Pages stay drafts.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-legal-founder.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

const PHONE = '+372 5646 9689'
const TEL = 'tel:+37256469689'
const EMAIL = '77futures77dada@gmail.com'
const LOCALES = { et: 'et-EE', en: 'en-GB', ru: 'ru-RU' }

async function open(locale = 'et', as = null, setup) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: LOCALES[locale] })
  await installFixtures(ctx, { as, locale })
  if (setup) await setup(ctx)
  return { ctx, p: await ctx.newPage() }
}
const hrefs = (p, prefix) => p.$$eval(`a[href^="${prefix}"]`, (as) => as.map((a) => a.getAttribute('href')))

for (const [path, locale, company] of [['/kontakt', 'et', 'BuildProof — ettevõte asutamisel'], ['/contact', 'en', 'BuildProof — company in formation']]) {
  test(`${path} (${locale}): seller, Tallinn, real phone and e-mail; no registry code or VAT line; still a draft`, async () => {
    const { ctx, p } = await open(locale)
    try {
      await p.goto(BASE + path, { waitUntil: 'networkidle' })
      const text = await p.locator('main').innerText()
      for (const s of [company, 'Artemi Nikolajev', 'Tallinn', PHONE, EMAIL]) assert.ok(text.includes(s), `missing «${s}»`)
      assert.doesNotMatch(text, /Registrikood|KMKR|Registry code|VAT number/)
      assert.equal(await p.locator('mark[data-missing]').count(), 0, 'nothing on the contact page is «lisamata»')
      assert.ok(await p.locator('[data-legal-review]').isVisible(), 'the page is still marked as a draft')
      assert.match(text, locale === 'et' ? /Eelnõu/ : /Draft|draft/)
    } finally { await ctx.close() }
  })
}

test('/tingimused names the founder as the provider, without an empty registry code', async () => {
  const { ctx, p } = await open('et')
  try {
    await p.goto(BASE + '/tingimused', { waitUntil: 'networkidle' })
    const text = await p.locator('main').innerText()
    assert.match(text, /Teenust osutab Artemi Nikolajev \(BuildProof — ettevõte asutamisel, aadress Tallinn\), edaspidi „meie“/)
    assert.doesNotMatch(text, /registrikood/i)
    assert.ok(text.includes(EMAIL))
  } finally { await ctx.close() }
})

test('/access: when sending fails, the request goes to the real e-mail and phone', async () => {
  const { ctx, p } = await open('et', null, (c) => c.route('**/api/access-request', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' })))
  try {
    await p.goto(BASE + '/access', { waitUntil: 'networkidle' })
    await p.getByLabel('Nimi').fill('Mart Sepp')
    await p.getByLabel('Telefon').fill('+372 5123 4567')
    await p.getByRole('button', { name: 'Saada taotlus' }).click()
    await p.locator('[data-access="ready"]').waitFor()
    const mail = await hrefs(p, 'mailto:')
    assert.ok(mail.some((h) => h.startsWith(`mailto:${EMAIL}?`)), `mailto: ${mail}`)
    assert.ok((await hrefs(p, 'tel:')).includes(TEL))
    assert.match(await p.locator('[data-access="ready"]').innerText(), new RegExp(PHONE.replace(/\+/g, '\\+')))
  } finally { await ctx.close() }
})

test('read-only banner: «Jätkamiseks võtke ühendust» writes to the real e-mail and shows the phone', async () => {
  const { ctx, p } = await open('et', 'gc', (c) => c.route('**/rest/v1/rpc/billing_account_status', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'read_only', days_remaining: 0, trial_ends_at: '2026-12-01T21:59:00Z', object_limit: 10 }) })))
  try {
    await p.goto(BASE + '/dashboard', { waitUntil: 'networkidle' })
    const block = p.locator('[data-contact-continue]').first()
    await block.waitFor({ timeout: 10000 })
    const link = block.getByRole('link', { name: /Jätkamiseks võtke ühendust/ })
    assert.match(await link.getAttribute('href'), new RegExp(`^mailto:${EMAIL}\\?subject=`))
    assert.ok((await hrefs(p, 'tel:')).includes(TEL))
    assert.ok((await block.innerText()).includes(EMAIL))
  } finally { await ctx.close() }
})

for (const locale of ['et', 'en', 'ru']) {
  test(`landing (${locale}): FAQ «write to us», footer and founder block carry the real e-mail and phone`, async () => {
    const { ctx, p } = await open(locale)
    try {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' })
      const faq = p.locator('#faq')
      await faq.scrollIntoViewIfNeeded()
      assert.equal(await faq.locator('[data-faq-contact]').count(), 2, 'both «write to us» answers carry the contacts')
      assert.ok((await faq.locator(`a[href="mailto:${EMAIL}"]`).count()) >= 2)
      const footer = p.locator('footer')
      assert.ok(await footer.locator(`a[href="mailto:${EMAIL}"]`).count())
      assert.ok(await footer.locator(`a[href="${TEL}"]`).count())
      assert.doesNotMatch(await footer.innerText(), /\[|lisamata|Registrikood|KMKR/)
      const founder = p.locator('#founder')
      await founder.scrollIntoViewIfNeeded() // sections appear on scroll (Reveal)
      await founder.getByText('Artemi Nikolajev').waitFor({ timeout: 10000 })
      assert.ok(await founder.locator(`a[href="mailto:${EMAIL}"]`).count())
    } finally { await ctx.close() }
  })
}
