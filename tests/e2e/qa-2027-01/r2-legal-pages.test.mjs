// QA 2027-01 R1-2: Tingimused / Privaatsus / Andmetöötlus / Kontakt exist in ET and EN, are marked as drafts
// under legal review, never show a [placeholder], and are linked from the landing footer and the login page.
// A production build fails while company data is missing.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r2-legal-pages.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

async function page(locale = 'et') {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: { et: 'et-EE', en: 'en-GB', ru: 'ru-RU' }[locale] })
  await installFixtures(ctx, { as: null, locale })
  return { ctx, p: await ctx.newPage() }
}

const DOCS = [
  // path, locale, heading, must mention
  ['/tingimused', 'et', 'Kasutustingimused', [/29 € objekti kohta/, /23\.59 Eesti aja järgi/, /pangaülekandega/, /ainult lugemiseks/, /Harju Maakohus/]],
  ['/privaatsus', 'et', 'Privaatsus ja andmekaitse', [/Supabase/, /Vercel/, /Andmekaitse Inspektsioon/, /Küpsiseid me ei kasuta/, /IKÜM art 6/]],
  ['/andmetootlus', 'et', 'Andmetöötluse leping', [/artiklile 28/, /Supabase/, /Vercel/, /48 tunni/, /Alamtöötlejad/]],
  // round 4 (owner): no legal entity yet, so no registry code / VAT number line at all (r4-legal-founder.test.mjs)
  ['/kontakt', 'et', 'Kontakt', [/Aadress: Tallinn/, /Kontaktisik: Artemi Nikolajev/]],
  ['/terms', 'en', 'Terms of use', [/€29 per site/, /23:59 Estonian time/, /bank transfer/, /read-only/]],
  ['/privacy', 'en', 'Privacy and data protection', [/Supabase/, /Vercel/, /Data Protection Inspectorate/, /no cookies/]],
  ['/dpa', 'en', 'Data processing agreement', [/Article 28/, /Sub-processors/, /48 hours/]],
  ['/contact', 'en', 'Contact', [/Address: Tallinn/, /Contact person: Artemi Nikolajev/]],
]

for (const [path, locale, heading, mentions] of DOCS) {
  test(`R1-2 ${path} (${locale}): the page exists, is marked as under legal review and shows no [placeholder]`, async () => {
    const { ctx, p } = await page(locale)
    try {
      await p.goto(BASE + path, { waitUntil: 'networkidle' })
      await p.getByRole('heading', { level: 1, name: heading }).waitFor({ timeout: 10000 })
      const text = await p.locator('main').innerText()
      assert.match(text, locale === 'et' ? /ülevaatamisel/ : /under legal review/)
      for (const re of mentions) assert.match(text, re)
      assert.doesNotMatch(text, /\[[^\]]*\]/, 'a [placeholder] is visible')
      assert.doesNotMatch(text, /[\u0400-\u04FF]/, 'Russian text on an ET/EN page')
      // a missing company value is marked as missing, not left empty
      const missing = await p.locator('mark[data-missing]').count()
      if (missing > 0) assert.match(text, locale === 'et' ? /lisamata/ : /to be added/)
      assert.equal(await p.evaluate(() => document.querySelector('article')?.getAttribute('lang')), locale)
    } finally { await ctx.close() }
  })
}

test('R1-2: the landing footer links to all four documents', async () => {
  const { ctx, p } = await page('et')
  try {
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    const nav = p.locator('footer nav')
    await nav.scrollIntoViewIfNeeded()
    for (const name of ['Tingimused', 'Privaatsus', 'Andmetöötluse leping', 'Kontakt']) assert.ok(await nav.getByRole('link', { name }).isVisible(), name)
    await nav.getByRole('link', { name: 'Privaatsus' }).click()
    await p.waitForURL('**/privaatsus')
    await p.getByRole('heading', { level: 1, name: 'Privaatsus ja andmekaitse' }).waitFor({ timeout: 10000 })
  } finally { await ctx.close() }
})

test('R1-2: the login page links to the terms and the privacy notice', async () => {
  const { ctx, p } = await page('et')
  try {
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
    for (const name of ['Tingimused', 'Privaatsus']) await p.getByRole('link', { name, exact: true }).waitFor({ timeout: 10000 })
  } finally { await ctx.close() }
})

// Round 4: seller, contacts, address and founder are filled; hosting, e-mail provider, DPA date and the
// deletion period are still the owner's to decide, so a production build still stops on them.
test('R1-2: a production build stops while the deletion period or the hosting are missing, not on the filled values', () => {
  const env = { ...process.env }
  delete env.ALLOW_PLACEHOLDERS
  const run = spawnSync(process.execPath, ['scripts/check-placeholders.mjs'], { cwd: ROOT, env, encoding: 'utf8' })
  assert.equal(run.status, 1)
  for (const re of [/deleteAfterDays:/, /hosting:/]) assert.match(run.stderr, re)
  for (const re of [/address:/, /FOUNDER = null/, /phone:/, /email:/, /founderName:/, /companyName:/, /registryCode:/, /vatNumber:/]) assert.doesNotMatch(run.stderr, re)
})
