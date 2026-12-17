// Quick screenshots of owner routes to plan the promos (not part of the build).
//   node capture/explore.mjs <base> <lang> <out-dir> <w>x<h> /route [/route …]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { installFixtures } from './fixtures-promo.mjs'
import { installLinksOwnerMocks } from '../../../scripts/lib/fixtures-links-owner.mjs'

const [base, lang, out, size, ...routes] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
for (const r of routes) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: lang === 'et' ? 'et-EE' : 'en-GB', isMobile: width < 500, hasTouch: width < 500 })
  await installFixtures(ctx, { as: 'gc', locale: lang })
  await installLinksOwnerMocks(ctx)
  const page = await ctx.newPage()
  await page.goto(base + '/' + r.replace(/^\//, ''))
  await page.waitForLoadState('networkidle')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/${r.replace(/\W+/g, '_')}-${width}.png`, fullPage: true })
  await ctx.close()
}
await browser.close()
