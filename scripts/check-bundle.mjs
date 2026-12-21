#!/usr/bin/env node
// check-bundle — what the built app sends to a phone (QA 2027-01, round 2: speed and security).
//
// 1. JS budget per route, in KB after brotli (what Vercel sends): the entry chunk, every chunk it
//    imports statically, and the route's own chunk with its static imports. Lazy chunks (three.js,
//    the signed-in app on `/`) are not counted for a route that does not import them.
// 2. Any single chunk over CHUNK_MAX fails, except the 3D model, which has its own limit.
// 3. Nothing extra in dist/: no source maps, no server secrets (service_role keys, sb_secret_),
//    no dev-only pages.
//
// Usage: node scripts/check-bundle.mjs [--dist dist] [--report]   (run after `npm run build`)
// --report prints the numbers and never fails (to set new budgets on purpose).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'

const argv = process.argv.slice(2)
const DIST = argv.includes('--dist') ? argv[argv.indexOf('--dist') + 1] : 'dist'
const REPORT = argv.includes('--report')

/** KB brotli. Measured 2026-12-21 (landing 127, /w 132, /c 124, app 208), plus about 10 % room. */
const ROUTE_BUDGET_KB = {
  '/ (landing)': 140,
  '/w (worker link)': 145,
  '/c (client link)': 140,
  'app (signed in)': 230,
}
const ROUTE_CHUNKS = {
  '/ (landing)': ['LandingPage'],
  '/w (worker link)': ['WorkerLink'],
  '/c (client link)': ['ClientView'],
  'app (signed in)': ['AuthenticatedRoutes'],
}
const CHUNK_MAX_KB = 70
/** The entry chunk: React, the router, i18next and the three locale files (about 32 KB br of them). */
const ENTRY_MAX_KB = 105
/** three.js: loaded only when the model is shown (phone: near the screen; desktop: when idle). */
const HOUSE_MODEL_MAX_KB = 150

const assets = join(DIST, 'assets')
const files = readdirSync(assets).filter((f) => f.endsWith('.js'))
const kb = new Map(files.map((f) => [f, brotliCompressSync(readFileSync(join(assets, f)), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length / 1024]))
const staticImports = (f) => {
  const src = readFileSync(join(assets, f), 'utf8')
  // `import{a as b}from"./x.js"` and `import"./x.js"`; `import("./x.js")` is lazy and not followed
  return [...src.matchAll(/(?:\bfrom\s*|\bimport\s*)["']\.\/([^"']+\.js)["']/g)].map((m) => m[1])
}
const closure = (roots) => {
  const seen = new Set()
  const walk = (f) => { if (seen.has(f) || !kb.has(f)) return; seen.add(f); staticImports(f).forEach(walk) }
  roots.forEach(walk)
  return seen
}
const named = (name) => files.filter((f) => new RegExp(`^${name}-[\\w-]+\\.js$`).test(f))

const html = readFileSync(join(DIST, 'index.html'), 'utf8')
const entry = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\/assets\/([^"]+\.js)"/g)].map((m) => m[1])
// main.tsx loads the router (App) at once on every route
const shell = [...entry, ...named('App')]

const failures = []
const rows = []
for (const [route, names] of Object.entries(ROUTE_CHUNKS)) {
  const own = names.flatMap(named)
  if (!own.length) { failures.push(`${route}: chunk ${names.join(', ')} not found in ${assets}`); continue }
  const set = closure([...shell, ...own])
  const total = [...set].reduce((a, f) => a + kb.get(f), 0)
  rows.push(`${route}: ${total.toFixed(1)} KB br in ${set.size} files (budget ${ROUTE_BUDGET_KB[route]})`)
  if (total > ROUTE_BUDGET_KB[route]) failures.push(`${route}: ${total.toFixed(1)} KB br > budget ${ROUTE_BUDGET_KB[route]} KB`)
}
for (const [f, size] of kb) {
  const max = /^HouseModel-/.test(f) ? HOUSE_MODEL_MAX_KB : entry.includes(f) ? ENTRY_MAX_KB : CHUNK_MAX_KB
  if (size > max) failures.push(`chunk ${f}: ${size.toFixed(1)} KB br > ${max} KB`)
}

// Nothing extra in dist/
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const all = walk(DIST)
for (const f of all) {
  const rel = relative(DIST, f).replace(/\\/g, '/')
  if (/\.map$/.test(f)) failures.push(`source map shipped: ${rel}`)
  if (/(^|\/)\.env/.test(rel)) failures.push(`env file shipped: ${rel}`)
  if (/House3DDev/.test(rel)) failures.push(`dev-only page shipped: ${rel}`)
  if (!/\.(js|html|css|json|txt|webmanifest|svg)$/.test(f)) continue
  const text = readFileSync(f, 'utf8')
  if (/sourceMappingURL=/.test(text)) failures.push(`source map link in ${rel}`)
  // a secret key value (supabase-js itself names the prefix `sb_secret_`, without a value) or the server env name
  if (/sb_secret_[\w-]{16,}|SUPABASE_SERVICE_ROLE_KEY/.test(text)) failures.push(`server secret in ${rel}`)
  for (const [jwt] of text.matchAll(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+/g)) {
    let role = ''
    try { role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role ?? '' } catch { /* not a JWT */ }
    if (role && role !== 'anon') failures.push(`a «${role}» key in ${rel}: only the anon key may reach the browser`)
  }
}

for (const r of rows) console.log(r)
const total = [...kb.values()].reduce((a, b) => a + b, 0)
const house = [...kb].find(([f]) => /^HouseModel-/.test(f))
console.log(`check-bundle: routes=${rows.length} chunks=${kb.size} js_total_kb_br=${total.toFixed(0)} house_model_kb_br=${house ? house[1].toFixed(0) : 'none'} files=${all.length} failures=${failures.length}${REPORT ? ' (report)' : ''}`)
if (failures.length) {
  for (const f of failures) console.log(`FAIL ${f}`)
  if (!REPORT) process.exit(1)
}
