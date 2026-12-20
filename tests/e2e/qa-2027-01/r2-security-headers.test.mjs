// QA 2027-01 R1-27: security headers from vercel.json (CSP with frame-ancestors, nosniff, X-Frame-Options,
// Referrer-Policy no-referrer on /w and /c, Permissions-Policy) are sent, and the app runs under them
// without a single CSP violation: landing, login, owner screens with the 3D model, worker and client links.
//
// Vercel is not run locally: this test serves a built dist/ itself and adds the headers of vercel.json
// the way Vercel matches them (source as a regular expression over the path).
//   QA_DIST=dist node --test tests/e2e/qa-2027-01/r2-security-headers.test.mjs
//   QA_VERCEL_JSON=<other checkout>/vercel.json shows the state of that checkout (e.g. main: no headers).
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from 'playwright-core'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const DIST = resolve(ROOT, process.env.QA_DIST ?? 'dist')
const VERCEL = JSON.parse(readFileSync(process.env.QA_VERCEL_JSON ?? join(ROOT, 'vercel.json'), 'utf8'))
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksPublicMocks, WORKER_TOKEN, CLIENT_TOKEN } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' }

/** Headers Vercel would send for a path: every matching rule, later rules override the same key. */
export function headersFor(path) {
  const out = {}
  for (const rule of VERCEL.headers ?? []) {
    if (new RegExp(`^${rule.source}$`).test(path)) for (const { key, value } of rule.headers) out[key.toLowerCase()] = value
  }
  return out
}

let server
let BASE
before(async () => {
  assert.ok(existsSync(join(DIST, 'index.html')), `no build at ${DIST} (QA_DIST)`)
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    let file = join(DIST, path)
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...headersFor(path) })
    res.end(readFileSync(file))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  BASE = `http://127.0.0.1:${server.address().port}`
})
const browser = await chromium.launch({ executablePath: await findChrome() })
after(async () => { await browser.close(); server?.close() })

test('R1-27: every page gets CSP with frame-ancestors none, nosniff, X-Frame-Options, Permissions-Policy, HSTS', () => {
  for (const path of ['/', '/login', '/dashboard', '/project/p1', '/w', '/c', '/assets/x.js']) {
    const h = headersFor(path)
    const csp = h['content-security-policy'] ?? ''
    assert.match(csp, /frame-ancestors 'none'/, `${path}: CSP`)
    assert.match(csp, /object-src 'none'/, `${path}: CSP`)
    assert.doesNotMatch(csp, /unsafe-eval/, `${path}: CSP`)
    assert.doesNotMatch(csp.match(/script-src[^;]*/)?.[0] ?? '', /unsafe-inline/, `${path}: script-src`)
    assert.equal(h['x-content-type-options'], 'nosniff', path)
    assert.equal(h['x-frame-options'], 'DENY', path)
    assert.match(h['permissions-policy'] ?? '', /camera=\(self\)/, path)
    assert.match(h['permissions-policy'] ?? '', /geolocation=\(\)/, path)
    assert.match(h['strict-transport-security'] ?? '', /max-age=\d{8}/, path)
  }
})

test('R1-27: /w and /c send Referrer-Policy: no-referrer from the server; other pages strict-origin-when-cross-origin', () => {
  for (const path of ['/w', '/c']) assert.equal(headersFor(path)['referrer-policy'], 'no-referrer', path)
  for (const path of ['/', '/login', '/wx', '/project/p1/w']) assert.equal(headersFor(path)['referrer-policy'], 'strict-origin-when-cross-origin', path)
})

test('R1-27: the inline scripts of index.html are allowed by hash (editing them needs a new hash)', async () => {
  const { createHash } = await import('node:crypto')
  const csp = headersFor('/')['content-security-policy'] ?? ''
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
  assert.ok(scripts.length > 0)
  for (const s of scripts) assert.ok(csp.includes(`'sha256-${createHash('sha256').update(s).digest('base64')}'`), `no hash for inline script «${s.slice(0, 40)}…»`)
})

/** Opens a page, returns the CSP violations it caused. */
async function violations(path, { as = null, links = false, waitFor = null, device = 'desktop' } = {}) {
  const opts = device === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }
  const ctx = await browser.newContext({ ...opts, locale: 'et-EE' })
  try {
    await installFixtures(ctx, { as, extended: true, locale: 'et' })
    if (links) await installLinksPublicMocks(ctx)
    await ctx.addInitScript(() => {
      window.__csp = []
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
    })
    const p = await ctx.newPage()
    const console = []
    p.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) console.push(m.text()) })
    await p.goto(BASE + path, { waitUntil: 'networkidle' })
    if (waitFor) await p.locator(waitFor).first().waitFor({ timeout: 15000 })
    await p.mouse.wheel(0, 4000)
    await p.waitForTimeout(800)
    return [...(await p.evaluate(() => window.__csp)), ...console]
  } finally { await ctx.close() }
}

const PAGES = [
  ['landing', '/', { waitFor: '.hero h1' }],
  ['login', '/login', { waitFor: 'input[type=email]' }],
  ['dashboard', '/dashboard', { as: 'gc', waitFor: 'main' }],
  ['overview with the 3D model', '/project/p1', { as: 'gc', waitFor: 'main' }],
  ['photos', '/project/p1/photos', { as: 'gc', waitFor: 'main' }],
  ['worker link', `/w#t=${WORKER_TOKEN}`, { links: true, waitFor: '[data-link-stages]', device: 'phone' }],
  ['client link', `/c#t=${CLIENT_TOKEN}`, { links: true, waitFor: 'main', device: 'phone' }],
]
for (const [name, path, opts] of PAGES) {
  test(`R1-27: ${name} runs under the CSP without violations`, async () => {
    assert.deepEqual(await violations(path, opts), [])
  })
}

test('R1-27: another site cannot show BuildProof in a frame', async () => {
  // the framing page is served from another origin (another port); without frame-ancestors the app renders in it
  const parent = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<iframe src="${BASE}/login" width="600" height="400"></iframe>`) })
  await new Promise((r) => parent.listen(0, '127.0.0.1', r))
  const ctx = await browser.newContext()
  try {
    const p = await ctx.newPage()
    await p.goto(`http://127.0.0.1:${parent.address().port}/`, { waitUntil: 'networkidle' })
    await p.waitForTimeout(1000)
    const frame = p.frames().find((f) => f !== p.mainFrame())
    assert.ok(frame, 'no iframe')
    const rendered = await frame.evaluate(() => !!document.querySelector('#root')).catch(() => false)
    assert.equal(rendered, false, `the app rendered inside a foreign frame (${frame.url()})`)
  } finally {
    await ctx.close()
    parent.close()
  }
})

test('R1-27: the build ships no source maps and no server secrets', () => {
  const files = []
  const walk = (dir) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else files.push(p) } }
  walk(DIST)
  assert.deepEqual(files.filter((f) => f.endsWith('.map')), [])
  for (const f of files.filter((f) => /\.(js|html|css)$/.test(f))) {
    const text = readFileSync(f, 'utf8')
    for (const re of [/service_role/, /SUPABASE_SERVICE/, /sk_live_/, /BEGIN (RSA )?PRIVATE KEY/, /DEMO_(ET|EN|RU)_PASSWORD/]) assert.doesNotMatch(text, re, `${f}: ${re}`)
  }
})
