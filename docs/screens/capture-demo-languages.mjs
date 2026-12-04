import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const capture = fileURLToPath(new URL('./capture.mjs', import.meta.url))
const args = [capture, ...process.argv.slice(2)]

for (const locale of ['ru', 'et', 'en']) {
  console.log(`\n--- ${locale.toUpperCase()} demo account ---`)
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, DEMO_LANG: locale },
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
