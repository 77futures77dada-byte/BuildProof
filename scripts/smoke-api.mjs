// Smoke test of a deployment's serverless functions: POST {} to every
// endpoint of api/*.ts (not api/tests, not api/_lib) and fail if a function
// crashed instead of answering — 500 FUNCTION_INVOCATION_FAILED (e.g. a module
// that is missing at runtime). Normal answers to an empty body are the app's
// own JSON errors: 400 / 401 / 403 / 404 / 405 / 422 and the like.
//
//   node scripts/smoke-api.mjs <baseUrl>
//   e.g. node scripts/smoke-api.mjs https://<preview>.vercel.app
// A preview behind Vercel Deployment Protection: set
// VERCEL_AUTOMATION_BYPASS_SECRET (sent as x-vercel-protection-bypass).
// Exit 1 on any crashed function, network error, or an answer from Vercel
// Deployment Protection instead of the function (that 401 proves nothing).
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const base = process.argv[2]?.replace(/\/+$/, '')
if (!base || !/^https?:\/\//.test(base)) {
  console.error('usage: node scripts/smoke-api.mjs <baseUrl>')
  process.exit(2)
}
const apiDir = fileURLToPath(new URL('../api/', import.meta.url))
const endpoints = readdirSync(apiDir, { withFileTypes: true })
  .filter((e) => e.isFile() && /\.ts$/.test(e.name) && !e.name.endsWith('.d.ts'))
  .map((e) => `/api/${e.name.replace(/\.ts$/, '')}`)
  .sort()

const headers = { 'content-type': 'application/json' }
if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET

const crashed = []
const unreached = []
for (const path of endpoints) {
  let line
  try {
    const res = await fetch(`${base}${path}`, { method: 'POST', headers, body: '{}', redirect: 'manual', signal: AbortSignal.timeout(30000) })
    const body = await res.text()
    const vercelError = res.headers.get('x-vercel-error') ?? ''
    const crash = res.status >= 500 && (vercelError === 'FUNCTION_INVOCATION_FAILED' || body.includes('FUNCTION_INVOCATION_FAILED'))
    const walled = res.status === 401 && ((res.headers.get('set-cookie') ?? '').includes('_vercel_sso') || /^\s*\{\s*"protection"/.test(body))
    if (crash) crashed.push(path)
    if (walled) unreached.push(path)
    line = `${crash ? 'FAIL' : walled ? 'PROT' : 'ok  '} ${String(res.status).padEnd(3)} ${path.padEnd(28)} ${(vercelError ? `[${vercelError}] ` : '') + body.replace(/\s+/g, ' ').slice(0, 100)}`
  } catch (err) {
    crashed.push(path)
    line = `FAIL --- ${path.padEnd(28)} ${String(err?.cause?.message ?? err?.message ?? err).slice(0, 100)}`
  }
  console.log(line)
}
if (unreached.length) console.log('PROT = Vercel Deployment Protection answered, the function was not called: set VERCEL_AUTOMATION_BYPASS_SECRET.')
console.log(`smoke-api: endpoints=${endpoints.length} crashed=${crashed.length}${crashed.length ? ` (${crashed.join(', ')})` : ''} protected=${unreached.length}`)
process.exit(crashed.length || unreached.length ? 1 : 0)
