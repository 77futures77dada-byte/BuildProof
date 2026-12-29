// Cold first screen, local fixture build. Start the server on port 5211.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { findChrome } from '../../../scripts/lib/fixtures.mjs'

const browser = await chromium.launch({ executablePath: await findChrome() })
try {
  for (const [locale, path] of [['ru', '/ru'], ['et', '/'], ['en', '/en']]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale })
    await page.goto('http://127.0.0.1:' + (process.env.APP_PORT || 5211) + path, { waitUntil: 'networkidle' })
    await page.locator('.levels button').first().waitFor({ state: 'attached' })
    await page.evaluate(() => document.fonts.ready)
    const result = await page.evaluate(() => {
      const entries = [...performance.getEntriesByType('resource'), ...performance.getEntriesByType('navigation')]
      return {
        payload: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        transfer: entries.reduce((sum, entry) => sum + entry.transferSize, 0),
        modelLoaded: entries.some(entry => entry.name.endsWith('.glb')),
      }
    })
    console.log(locale, result)
    assert.equal(result.modelLoaded, false)
    assert.ok(result.transfer <= 305000, locale + ' exceeds the mobile budget')
    await page.close()
  }
} finally {
  await browser.close()
}
