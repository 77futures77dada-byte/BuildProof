// QA 2027-01 R1-8 / R1-28 / R1-39: link previews, <html lang> and tab titles follow the page's language.
// WhatsApp, Slack and search engines read the HTML as served (no JS), so the checks fetch raw HTML.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317) that serves dist/ as files,
// with index.html for unknown paths (vite preview or scratchpad serve.mjs).
//   node --test tests/e2e/qa-2027-01/r2-meta-locale.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

const CYRILLIC = /[\u0400-\u04FF]/

async function head(path) {
  const res = await fetch(BASE + path)
  assert.equal(res.status, 200, `${path}: HTTP ${res.status}`)
  const html = await res.text()
  const meta = (attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1] ?? null
  return {
    lang: html.match(/<html lang="([^"]*)"/)?.[1] ?? null,
    title: html.match(/<title>([^<]*)<\/title>/)?.[1] ?? null,
    description: meta('name', 'description'),
    robots: meta('name', 'robots'),
    ogLocale: meta('property', 'og:locale'),
    ogTitle: meta('property', 'og:title'),
    ogDescription: meta('property', 'og:description'),
    ogImage: meta('property', 'og:image'),
    ogUrl: meta('property', 'og:url'),
    twitterTitle: meta('name', 'twitter:title'),
  }
}

test('R1-8: the site (/) is served with lang="et" and an Estonian preview', async () => {
  const h = await head('/')
  assert.equal(h.lang, 'et')
  assert.equal(h.ogLocale, 'et_EE')
  for (const [k, v] of Object.entries(h)) if (v) assert.doesNotMatch(v, CYRILLIC, `${k}: «${v}»`)
  assert.match(h.ogImage ?? '', /\/og-image\.png$/)
  assert.match(h.description ?? '', /Töölised/)
})

// what vercel.json rewrites each address to, and what the preview must say there
const PAGES = [
  ['/en', 'en', 'en_GB', /og-image-en\.png$/, /site progress/, null],
  ['/ru', 'ru', 'ru_RU', /og-image-ru\.png$/, /ход стройки/, null],
  ['/w', 'et', 'et_EE', /og-image\.png$/, /aruande saatmine/, 'noindex,nofollow'],
  ['/c', 'et', 'et_EE', /og-image\.png$/, /objekti käik/, 'noindex,nofollow'],
]
const rewrites = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')).rewrites

for (const [path, lang, ogLocale, image, title, robots] of PAGES) {
  test(`R1-8: ${path} has its own preview (lang=${lang}, ${ogLocale})`, async () => {
    const rule = rewrites.find((r) => r.source === path)
    assert.ok(rule, `vercel.json has no rewrite for ${path}`)
    const h = await head(rule.destination)
    assert.equal(h.lang, lang)
    assert.equal(h.ogLocale, ogLocale)
    assert.match(h.ogImage ?? '', image)
    assert.match(h.ogTitle ?? '', title)
    assert.equal(h.ogTitle, h.twitterTitle)
    assert.match(h.ogUrl ?? '', new RegExp(`${path}$`))
    assert.equal(h.robots, robots)
    if (lang !== 'ru') for (const [k, v] of Object.entries(h)) if (v) assert.doesNotMatch(v, CYRILLIC, `${k}: «${v}»`)
  })
}

test('R1-8: the catch-all rewrite stays last, so /en, /ru, /w and /c are not swallowed by it', () => {
  assert.equal(rewrites.at(-1).source, '/(.*)')
  assert.equal(rewrites.at(-1).destination, '/index.html')
})

async function page({ browserLocale = 'et-EE', stored = 'et', device = 'desktop' } = {}) {
  const opts = device === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }
  const ctx = await browser.newContext({ ...opts, locale: browserLocale })
  await installFixtures(ctx, { as: null, locale: stored ?? 'et' })
  // no stored choice: the app has to pick from the browser's languages or fall back
  if (!stored) await ctx.addInitScript(() => { try { localStorage.removeItem('buildproof.locale') } catch { /* none */ } })
  return { ctx, p: await ctx.newPage() }
}

test('R1-28: a German browser with no stored choice gets the Estonian site, not Russian', async () => {
  const { ctx, p } = await page({ browserLocale: 'de-DE', stored: null })
  try {
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    await p.locator('.hero h1').waitFor()
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'et')
    assert.match(await p.locator('.hero h1').innerText(), /Lõpetage/)
  } finally { await ctx.close() }
})

test('R1-8: /en opens the English landing even when Estonian is stored; the switcher keeps the address in step', async () => {
  const { ctx, p } = await page({ stored: 'et' })
  try {
    await p.goto(BASE + '/en', { waitUntil: 'networkidle' })
    await p.locator('.hero h1').waitFor()
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'en')
    assert.match(await p.locator('.hero h1').innerText(), /Stop calling/)
    await p.locator('.lang').getByRole('button', { name: 'RU' }).click()
    await p.waitForURL((u) => u.pathname === '/ru')
    await p.locator('.lang').getByRole('button', { name: 'ET' }).click()
    await p.waitForURL((u) => u.pathname === '/')
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'et')
  } finally { await ctx.close() }
})

test('R1-39: the tab title names the page in the page language', async () => {
  const { ctx, p } = await page({ stored: 'et' })
  try {
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' })
    await p.waitForFunction(() => document.title === 'Sisselogimine · BuildProof', null, { timeout: 10000 })
    await p.goto(BASE + '/en', { waitUntil: 'networkidle' })
    await p.waitForFunction(() => document.title.startsWith('BuildProof — site progress'), null, { timeout: 10000 })
    await p.goto(BASE + '/no-such-page', { waitUntil: 'networkidle' })
    await p.waitForFunction(() => document.title === 'Lehte ei leitud · BuildProof', null, { timeout: 10000 })
  } finally { await ctx.close() }
})

test('R1-8: index.html carries exactly the Estonian block of scripts/lib/meta-pages.mjs, and every card image exists', async () => {
  const { META_PAGES, metaBlock } = await import(new URL('../../../scripts/lib/meta-pages.mjs', import.meta.url))
  const index = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8')
  assert.ok(index.includes(metaBlock(META_PAGES.et)), 'index.html head differs from metaBlock(META_PAGES.et)')
  assert.match(index, /<html lang="et">/)
  for (const page of Object.values(META_PAGES)) {
    const res = await fetch(BASE + page.image)
    assert.equal(res.status, 200, page.image)
    assert.equal(res.headers.get('content-type'), 'image/png', page.image)
  }
})
