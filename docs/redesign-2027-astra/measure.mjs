// Two local builds, both using scripts/lib/fixtures.mjs. Never use live credentials here.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { findChrome } from '../../scripts/lib/fixtures.mjs'
import { setupBefore } from './audit/capture.mjs'

const pages = { landing: '', owner: '/owner', overview: '/overview', worker: '/w', client: '/c' }
const browser = await chromium.launch({ executablePath: await findChrome() })
const rows = []
async function sample(name, width, after) {
  const ctx = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    hasTouch: width === 390, locale: 'et-EE', colorScheme: 'light', serviceWorkers: 'block',
  })
  try {
    const path = await setupBefore(ctx, name, 'et', 'light')
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      let start = 0, last = 0, sum = 0
      window.vitals = { lcp: 0, cls: 0 }
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.vitals.lcp = Math.round(e.startTime)
      }).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          if (e.hadRecentInput) continue
          if (!sum || e.startTime - last >= 1000 || e.startTime - start >= 5000) {
            start = e.startTime
            sum = 0
          }
          last = e.startTime
          sum += e.value
          window.vitals.cls = Math.max(window.vitals.cls, sum)
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto(after ? 'http://127.0.0.1:5194/concept' + pages[name] + '?lang=et&theme=light' : 'http://127.0.0.1:5185' + path)
    await page.waitForSelector(after ? '.astra h1' : ({
      landing: 'h1', overview: '[data-block=stages]', worker: '[data-link-stages]', client: '[data-client-contact]', owner: 'h1',
    })[name])
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1000)
    const result = await page.evaluate(() => window.vitals)
    if (!result.lcp) throw Error('LCP missing for ' + name)
    const row = { name, width, version: after ? 'after' : 'before', lcp: result.lcp, cls: +result.cls.toFixed(5) }
    console.log(JSON.stringify(row))
    rows.push(row)
  } finally { await ctx.close() }
}

try {
  for (const width of [390, 1440]) for (const name of Object.keys(pages)) {
    for (let i = 0; i < 3; i++) {
      await sample(name, width, i === 1)
      await sample(name, width, i !== 1)
    }
    writeFileSync(new URL('./vitals.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
  }
} finally { await browser.close() }
