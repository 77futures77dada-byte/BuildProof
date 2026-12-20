// Load-tolerant runner for the QA 2027-01 E2E suite.
//   node tests/e2e/qa-2027-01/run.mjs [file-glob ...]
// Runs the test files with limited parallelism (QA_CONCURRENCY, default 2): every file opens its
// own Chrome, and with one Chrome per CPU core a busy machine starts timing out on fixed waits.
// QA_BASE / CHROME_PATH are passed through to the tests.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

const dir = fileURLToPath(new URL('.', import.meta.url))
const root = fileURLToPath(new URL('../../../', import.meta.url))
const args = process.argv.slice(2)
const files = args.length ? args : readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => relative(root, join(dir, f)))
const concurrency = String(Math.max(1, Number(process.env.QA_CONCURRENCY) || 2))
const res = spawnSync(process.execPath, ['--test', `--test-concurrency=${concurrency}`, ...files], { cwd: root, stdio: 'inherit' })
process.exit(res.status ?? 1)
