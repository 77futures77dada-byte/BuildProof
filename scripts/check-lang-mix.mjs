// One language per screen: renders the key routes on the fixture stand in ET,
// EN and RU and fails when interface text is in another script.
//
//   ET / EN: no Cyrillic in interface text.
//   ET:      also no English left over (distinctly English words: the, and,
//            your, report, stage… — none of them is an Estonian word).
//   RU:      no Latin words outside brands, units and tokens of
//            scripts/check-ru-latin.allow.json.
//
// What is NOT interface text and is skipped:
//   - user data: every string value of the fixtures (projects, addresses,
//     people, issues, tasks, captions, link names, firms, e-mails…), collected
//     from scripts/lib/fixtures*.mjs — an allowlist by value, not by regex.
//     Stage names from the template (ru.json `stageTemplates`) are NOT data:
//     they must go through stageLabel() and are checked;
//   - text inside an element whose `lang` differs from the page language (the
//     language switcher names each language in itself).
// Checked: visible text nodes and aria-label / alt / title / placeholder of
// visible elements, plus document.title.
//
// Serves the existing dist/ (built against the fixture Supabase, as for
// check-overflow; node scripts/run-checks.mjs builds it).
//
//   node scripts/check-lang-mix.mjs [--only <substring>] [--verbose]
// Exit 1 on any finding; each is printed as `route | lang | text`.
// Last line: `check-lang-mix: routes=… loads=… findings=…`.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { extraUsers, findChrome, installFixtures, TABLES } from './lib/fixtures.mjs'
import { installLinksOwnerMocks, WORKER_LINKS, CLIENT_LINKS, PREVIEW } from './lib/fixtures-links-owner.mjs'
import { installLinksPublicMocks, WORKER_TOKEN, CLIENT_TOKEN, STAGES, REPORTS, CLIENT } from './lib/fixtures-links-public.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const ONLY = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null
const VERBOSE = argv.includes('--verbose')

// ---------- routes ----------
const P = '/project/p1'
/** [name, path, as (fixture user, null = signed out), width] */
const ROUTES = [
  ['landing', '/', null, 1440],
  ['login', '/login', null, 1440],
  ['dashboard', '/dashboard', 'gc', 1440],
  ['tariff', '/tariff', 'gc', 1440],
  ['overview', P, 'gc', 1440],
  ['stages', `${P}/stages`, 'gc', 1440],
  ['photos', `${P}/photos`, 'gc', 1440],
  ['issues', `${P}/issues`, 'gc', 1440],
  ['tasks', `${P}/tasks`, 'gc', 1440],
  ['people', `${P}/settings`, 'gc', 1440],
  ['links', `${P}/links`, 'gc', 1440],
  ['review', '/review', 'gc', 1440],
  ['overview (phone)', P, 'gc', 390],
  ['worker today', `${P}/today`, 'w1', 390],
  ['foreman overview', P, 'foreman', 390],
  ['client account', P, 'client', 390],
  ['worker link', `/w#t=${WORKER_TOKEN}`, null, 390],
  ['client link', `/c#t=${CLIENT_TOKEN}`, null, 390],
].filter(([name, path]) => !ONLY || name.includes(ONLY) || path.includes(ONLY))
const LANGS = ['et', 'en', 'ru']

// ---------- allowlists ----------
const ru = JSON.parse(readFileSync(join(root, 'src/i18n/locales/ru.json'), 'utf8'))
const TEMPLATE_NAMES = new Set(Object.values(ru.stageTemplates))
/** Keys whose values are codes, not text people read. */
const CODE_KEYS = new Set(['id', 'role', 'status', 'priority', 'locale', 'storage_path', 'path', 'url', 'photo_path', 'project_id', 'company_id', 'stage_template_id', 'disclaimer'])

function collect(value, out, key = '') {
  if (typeof value === 'string') {
    if (!CODE_KEYS.has(key) && !TEMPLATE_NAMES.has(value) && /\p{L}/u.test(value)) out.add(value)
  } else if (Array.isArray(value)) {
    for (const v of value) collect(v, out, key)
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collect(v, out, k)
  }
  return out
}
const DATA = [...collect([TABLES, extraUsers, WORKER_LINKS, CLIENT_LINKS, PREVIEW, STAGES, REPORTS, CLIENT], new Set())]
  // sessions sign in as `<user id>@example.ee`
  .concat(Object.values({ ...TABLES.profiles.reduce((m, p) => ({ ...m, [p.id]: `${p.id}@example.ee` }), {}), x: 'u-client@example.ee', y: 'u-foreman@example.ee' }))
  .sort((a, b) => b.length - a.length)

const { tokens } = JSON.parse(readFileSync(join(root, 'scripts/check-ru-latin.allow.json'), 'utf8'))
const LATIN_OK = new Set([...tokens, 'BuildProof', 'ET', 'RU', 'EN'].map((t) => t.toLowerCase()))

function stripData(text) {
  let s = text
  for (const d of DATA) if (s.includes(d)) s = s.split(d).join(' ')
  return s
}
const CYRILLIC = /\p{Script=Cyrillic}/u
/** English words that never occur in Estonian text (an English leftover on an ET screen). */
const ENGLISH = /\b(?:the|and|with|your|you|is|are|for|this|that|from|not|sign|report|reports|stage|stages|photo|photos|site|sites|start|free|days|waiting|review|worker|workers|owner|client|people|tasks|issues|settings|overview|loading|send|sent|accepted|checked)\b/i
function offending(lang, raw) {
  const text = stripData(raw)
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/[\p{L}\p{N}._+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, ' ')
  if (lang === 'et') return CYRILLIC.test(text) || ENGLISH.test(text)
  if (lang !== 'ru') return CYRILLIC.test(text)
  // «3D-модель»: the digits belong to the token (as in check-ru-latin)
  const words = text.match(/\p{N}*\p{Script=Latin}[\p{Script=Latin}\p{N}²'’-]*/gu) ?? []
  return words.map((w) => w.replace(/[-'’]+$/u, '').toLowerCase())
    .some((w) => !LATIN_OK.has(w) && !LATIN_OK.has(w.replace(/^\p{N}+/u, '')))
}

// ---------- preflight ----------
const dist = join(root, 'dist')
const assets = join(dist, 'assets')
if (!existsSync(join(dist, 'index.html')) || !readdirSync(assets).some((f) => f.endsWith('.js') && readFileSync(join(assets, f), 'utf8').includes('fixture.supabase.co'))) {
  console.error('check-lang-mix: dist/ missing or not built with VITE_SUPABASE_URL=https://fixture.supabase.co (node scripts/run-checks.mjs builds it).')
  process.exit(1)
}
const chrome = await findChrome()
if (!chrome) { console.error('check-lang-mix: no local Chrome/Edge found; set CHROME_PATH.'); process.exit(1) }
const server = await preview({ root, logLevel: 'silent', preview: { port: 4395, strictPort: false, open: false, host: '127.0.0.1' } })
const base = (server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:4395/').replace(/\/$/, '')
const browser = await chromium.launch({ executablePath: chrome })

/** Visible interface strings of the page (text nodes + labels), each with its nearest `lang`. */
function grab() {
  const pageLang = document.documentElement.lang || ''
  const out = []
  const visible = (el) => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.display === 'none' || s.visibility === 'hidden') return false
      if (e.getAttribute('aria-hidden') === 'true' && e.tagName !== 'svg') return false
    }
    return true
  }
  const foreignLang = (el) => {
    const host = el.closest('[lang]')
    const l = host?.getAttribute('lang') ?? pageLang
    return l && pageLang && l.slice(0, 2) !== pageLang.slice(0, 2)
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.replace(/\s+/g, ' ').trim()
    const el = n.parentElement
    if (!text || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue
    if (!visible(el) || foreignLang(el)) continue
    out.push(text)
  }
  for (const el of document.body.querySelectorAll('[aria-label],[alt],[title],[placeholder]')) {
    if (!visible(el) || foreignLang(el)) continue
    for (const a of ['aria-label', 'alt', 'title', 'placeholder']) {
      const v = el.getAttribute(a)?.trim()
      if (v) out.push(`[${a}] ${v}`)
    }
  }
  if (document.title) out.push(`[title] ${document.title}`)
  return out
}

const findings = []
let loads = 0
for (const lang of LANGS) {
  for (const [name, path, as, width] of ROUTES) {
    const touch = width < 1024
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch, locale: lang === 'en' ? 'en-GB' : lang === 'et' ? 'et-EE' : 'ru-RU' })
    await installFixtures(ctx, { as, extended: true })
    await installLinksOwnerMocks(ctx)
    await installLinksPublicMocks(ctx)
    // the stored device choice wins over the profile locale (src/lib/locale.ts)
    await ctx.addInitScript((l) => { try { localStorage.setItem('buildproof.locale', l) } catch { /* none */ } }, lang)
    const page = await ctx.newPage()
    try {
      await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 30000 })
      await page.waitForTimeout(400)
      const strings = [...new Set(await page.evaluate(grab))]
      loads += 1
      const bad = strings.filter((s) => offending(lang, s.replace(/^\[[a-z-]+\] /, '')))
      for (const s of bad) findings.push(`${name} (${path.split('#')[0]}) | ${lang} | ${s.slice(0, 160)}`)
      if (VERBOSE) console.log(`${name} ${lang}: ${strings.length} strings, ${bad.length} bad`)
    } catch (err) {
      findings.push(`${name} (${path.split('#')[0]}) | ${lang} | route did not load: ${String(err).slice(0, 120)}`)
    } finally {
      await ctx.close()
    }
  }
}
await browser.close()
await new Promise((r) => server.httpServer.close(r))

if (findings.length) {
  console.log('FAILURES:')
  for (const f of findings) console.log(`  ${f}`)
}
console.log(`check-lang-mix: routes=${ROUTES.length} loads=${loads} findings=${findings.length}`)
process.exit(findings.length ? 1 : 0)
