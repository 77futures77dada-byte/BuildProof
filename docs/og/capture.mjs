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
  background: var(--bg); color: var(--fg); font-family: var(--font-sans); font-weight: 400; }
.brand { display: flex; align-items: center; gap: 28px; }
.word { font-size: 88px; line-height: 1; font-weight: 500; letter-spacing: -0.01em; }
.lead { margin: 56px 0 0; font-size: 32px; line-height: 1.45; }
.lead b { font-weight: 500; }
.lead span { color: var(--muted); }
.bar { margin-top: 48px; display: flex; align-items: center; gap: 24px; }
.track { width: 360px; height: 10px; background: var(--line); position: relative; }
.fill { position: absolute; inset: 0 auto 0 0; width: 64%; background: var(--accent); }
.num { font-family: var(--font-mono); font-size: 32px; font-variant-numeric: tabular-nums; }
.foot { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: var(--accent); }
</style></head><body><div class="card bp-ink">
  <div class="brand"><svg width="96" height="96" viewBox="0 0 36 36" aria-hidden="true" fill="var(--accent)">
    <path fill-rule="evenodd" d="M2 2h32v32H2zm4 4v7h8V6zm12 0v7h12V6zM6 17v13h8V17zm12 0v13h12V17z"/>
    <path d="M18 17l12 13H18z"/>
  </svg>
    <div class="word">BuildProof</div></div>
  <p class="lead">${lead}</p>
  <div class="bar"><div class="track"><div class="fill"></div></div><span class="num">64%</span></div>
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
  if (!families.some((f) => f.startsWith('Plex Site'))) throw new Error(`og-image: Plex Site did not load (${families.join(', ') || 'nothing'})`)
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } })
  console.log(`og-image: ${out} (fonts: ${[...new Set(families)].join(', ')})`)
  await page.close()
}
await browser.close()
