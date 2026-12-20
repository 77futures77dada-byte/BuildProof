// Fails the production build while src/config/legal.ts still contains
// [placeholder] values (company name, address, phone, hosting, …) or
// src/config/founder.ts is still empty: the footer, «Taotle ligipääsu» and the
// legal pages (Tingimused, Privaatsus, Andmetöötlus, Kontakt) need them.
// Runs as `prebuild`. Preview builds may opt out with ALLOW_PLACEHOLDERS=1;
// switch it off on Vercel once both files are filled (QA 2027-01 R1-2).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = fileURLToPath(new URL('../src/config/legal.ts', import.meta.url))
const source = readFileSync(file, 'utf8')

// Quoted string values whose whole content is "[...]", e.g. founderName: '[Имя Фамилия]'.
const found = [...source.matchAll(/^\s*(\w+):\s*(['"`])(\[[^\n]*?\])\2/gm)].map(([, key, , value]) => `${key}: ${value}`)
// …and values left empty: '' is a placeholder too.
for (const [, key] of source.matchAll(/^\s*(\w+):\s*(['"`])\2/gm)) found.push(`${key}: (empty)`)

const founderFile = fileURLToPath(new URL('../src/config/founder.ts', import.meta.url))
if (/export const FOUNDER\b[^=]*=\s*null\b/.test(readFileSync(founderFile, 'utf8'))) found.push('founder.ts: FOUNDER = null (name, contact, three lines)')

if (found.length === 0) {
  console.log('check-placeholders: src/config/legal.ts and founder.ts are filled.')
} else if (process.env.ALLOW_PLACEHOLDERS === '1') {
  console.warn(`check-placeholders: ALLOW_PLACEHOLDERS=1, building with ${found.length} missing value(s) in src/config/legal.ts / founder.ts.`)
} else {
  console.error('check-placeholders: src/config/legal.ts / founder.ts still have missing values that would ship to production:')
  for (const line of found) console.error(`  ${line}`)
  console.error('Fill them in, or build a preview with ALLOW_PLACEHOLDERS=1.')
  process.exit(1)
}
