// public/og-image.png (ET), og-image-en.png, og-image-ru.png — the link preview cards (1200 × 630)
// for og:image / twitter:image of index.html and the per-language pages (scripts/lib/meta-pages.mjs).
//
// Drawn from the product's own tokens and fonts: the colours are the variables of
// src/styles/tokens.css (inlined), the families are its --font-sans / --font-mono,
// and the font files come from the served app (/fonts/…). Change the font or the
// palette there, then run this again.
//
//   ALLOW_PLACEHOLDERS=1 npx vite build && npx vite preview --port 4342
//   node docs/og/capture.mjs http://localhost:4342
//
// Needs `playwright-core` and a local Chrome (CHROME_PATH or the usual install paths).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findChrome } from '../../scripts/lib/fixtures.mjs'

const base = (process.argv[2] ?? 'http://localhost:4342').replace(/\/$/, '')
const tokens = readFileSync(fileURLToPath(new URL('../../src/styles/tokens.css', import.meta.url)), 'utf8')
// @theme blocks are Tailwind-only (a browser drops them): lift the two font stacks out of them
const stack = (name) => tokens.match(new RegExp(`--font-${name}:\\s*([^;]+);`))?.[1] ?? 'sans-serif'

const card = (lang, lead) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
${tokens}
:root { --font-sans: ${stack('sans')}; --font-mono: ${stack('mono')}; }
html, body { margin: 0; }
.card { box-sizing: border-box; width: 1200px; height: 630px; padding: 96px 96px 0; position: relative; overflow: hidden;
  background: var(--inverse-deep); color: var(--inverse-fg); font-family: var(--font-sans); font-weight: 400;
  background-image: linear-gradient(var(--inverse-line) 1px, transparent 1px), linear-gradient(90deg, var(--inverse-line) 1px, transparent 1px);
  background-size: 48px 48px; background-position: -1px -1px; }
.card::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, var(--inverse-deep) 45%, transparent); }
.card > * { position: relative; z-index: 1; }
.brand { display: flex; align-items: center; gap: 28px; }
.tile { width: 96px; height: 96px; border-radius: 4px; background: var(--inverse-bg); border: 1px solid var(--inverse-line); display: grid; place-items: center; }
.word { font-size: 88px; line-height: 1; font-weight: 500; letter-spacing: -0.01em; }
.lead { margin: 56px 0 0; font-size: 32px; line-height: 1.45; }
.lead b { font-weight: 500; }
.lead span { color: var(--inverse-muted); }
.bar { margin-top: 48px; display: flex; align-items: center; gap: 24px; }
.track { width: 360px; height: 10px; background: var(--inverse-field); position: relative; }
.fill { position: absolute; inset: 0 auto 0 0; width: 64%; background: var(--inverse-fg); }
.gate { position: absolute; left: 52%; top: -7px; width: 3px; height: 24px; background: var(--accent); }
.num { font-family: var(--font-mono); font-size: 32px; font-variant-numeric: tabular-nums; }
.foot { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: var(--accent); }
</style></head><body><div class="card">
  <div class="brand"><div class="tile"><svg width="58" height="58" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M2 16V8l7-6 7 6v8" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M6.2 11l2.2 2.2 4-4.4" fill="none" stroke="var(--inverse-fg)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <div class="word">BuildProof</div></div>
  <p class="lead">${lead}</p>
  <div class="bar"><div class="track"><div class="fill"></div><div class="gate"></div></div><span class="num">64%</span></div>
  <div class="foot"></div>
</div></body></html>`

// One card per language; the Estonian one is the default og-image.png.
const CARDS = [
  ['et', 'og-image.png', '<b>Ehitusobjektide käik</b> fotode ja aruannetega.<br><span>Etapid, kontrollitud protsent, kiired probleemid.</span>'],
  ['en', 'og-image-en.png', '<b>Construction progress</b> from photos and reports.<br><span>Stages, checked percentages, urgent problems.</span>'],
  ['ru', 'og-image-ru.png', '<b>Ход стройки</b> по&nbsp;фото и&nbsp;отчётам.<br><span>Этапы, проверенный процент, срочные проблемы.</span>'],
]

const browser = await chromium.launch({ executablePath: (await findChrome()) ?? undefined })
for (const [lang, file, lead] of CARDS) {
  const out = fileURLToPath(new URL(`../../public/${file}`, import.meta.url))
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  // served from the app's origin, so tokens.css's /fonts/… URLs load the real files
  await page.route(`${base}/__og`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: card(lang, lead) }))
  await page.goto(`${base}/__og`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const families = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`))
  if (!families.some((f) => f.startsWith('Fira Sans'))) throw new Error(`og-image: Fira Sans did not load (${families.join(', ') || 'nothing'})`)
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } })
  console.log(`og-image: ${out} (fonts: ${[...new Set(families)].join(', ')})`)
  await page.close()
}
await browser.close()
