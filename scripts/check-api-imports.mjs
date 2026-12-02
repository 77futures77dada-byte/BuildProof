// Fails when a serverless function in api/ imports a sibling with a `.ts`
// specifier. Vercel compiles api/*.ts to .js but keeps specifiers as written,
// so './_lib/backend.ts' is a missing file at runtime: every function that
// imports it answers 500 FUNCTION_INVOCATION_FAILED (ERR_MODULE_NOT_FOUND).
// Use './_lib/backend.js' instead. api/tests is not deployed and is skipped.
//
//   node scripts/check-api-imports.mjs
// Last line: `check-api-imports: files=… offending=…`; exit 1 if any.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const apiDir = join(root, 'api')
const SKIP = new Set(['tests'])

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return SKIP.has(e.name) && dir === apiDir ? [] : files(join(dir, e.name))
    return /\.(?:[cm]?ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts') ? [join(dir, e.name)] : []
  })
}

// static `import … from '…'` / `export … from '…'`, bare `import '…'`, dynamic `import('…')`
const SPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\1/g
const list = files(apiDir)
const offending = []
for (const file of list) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(SPEC)) {
      if (/\.(?:[cm]?ts|tsx)$/.test(m[2])) offending.push(`${relative(root, file).replace(/\\/g, '/')}:${i + 1}: ${m[2]} (use ${m[2].replace(/\.([cm]?)tsx?$/, '.$1js')})`)
    }
  })
}
for (const o of offending) console.log(o)
console.log(`check-api-imports: files=${list.length} offending=${offending.length}`)
process.exit(offending.length ? 1 : 0)
