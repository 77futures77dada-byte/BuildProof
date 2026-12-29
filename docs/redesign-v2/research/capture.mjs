import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const publicPages = {
  'bauhub-price': 'https://bauhub.ee/hinnad',
  'dalux-price': 'https://www.dalux.com/products/dalux-field-basic/',
  'planradar-price': 'https://www.planradar.com/pricing/',
  'fieldwire-price': 'https://www.fieldwire.com/pricing/',
  'procore-price': 'https://www.procore.com/pricing',
  'buildertrend-price': 'https://buildertrend.com/pricing/',
  'companycam-price': 'https://companycam.com/pricing',
  'raken-price': 'https://www.rakenapp.com/pricing',
  'openspace-price': 'https://www.openspace.ai/pricing/',
  'remato-price': 'https://remato.com/pricing/',
  'congrid-price': 'https://congrid.com/pricing/',
  'sitedrive-price': 'https://sitedrive.com/pricing',
  'openspace-progress': 'https://www.openspace.ai/products/progress-tracking/',
  'buildots-progress': 'https://buildots.com/solutions/project-teams/',
  'mestamaster-progress': 'https://www.mestamaster.com/en/product/',
  'bauhub-progress': 'https://bauhub.ee/support/how-to-create-a-progress-report',
  'planradar-progress': 'https://help.planradar.com/en/plans/',
  bauhub: 'https://bauhub.ee/',
  dalux: 'https://www.dalux.com/',
  planradar: 'https://www.planradar.com/',
  fieldwire: 'https://www.fieldwire.com/',
  procore: 'https://www.procore.com/',
  buildertrend: 'https://buildertrend.com/',
  companycam: 'https://companycam.com/',
  raken: 'https://www.rakenapp.com/',
  openspace: 'https://www.openspace.ai/',
  buildots: 'https://buildots.com/',
  remato: 'https://remato.com/',
  congrid: 'https://congrid.com/',
  sitedrive: 'https://sitedrive.com/',
  mestamaster: 'https://www.mestamaster.com/en/',
}

const evidence = {
  'openspace-progress': /Progress Data grid showing completion percentages/i,
  'buildots-progress': /track progress with precision/i,
  'mestamaster-progress': /workers submit completed tasks/i,
  'planradar-progress': /one folder per building/i,
  'congrid-price': /149€\s*\/\s*month/i,
}
const ids = process.argv.slice(2)
const pending = Object.entries(publicPages).filter(([id]) => !ids.length || ids.includes(id))
if (!pending.length) throw Error('No matching page')
const browser = await chromium.launch({ channel: 'chrome' })

async function capture() {
  while (pending.length) {
    const [id, url] = pending.shift()
    // Isolate each public page. No saved profile, credentials, or internal routes.
    const page = await browser.newPage({
      locale: 'en-US',
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: process.env.RESEARCH_ALLOW_TLS_ERRORS === '1',
    })
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 50000 })
      if (!response?.ok()) throw Error('HTTP ' + response?.status())
      await page.waitForLoadState('load', { timeout: 8500 }).catch(() => {})
      await page.waitForTimeout(3600)
      for (const frame of page.frames()) {
        const refuse = frame.getByRole('button', { name: /^(disable all|reject analytics|reject( all( cookies)?)?|decline( all( cookies)?)?|deny( all)?|use necessary cookies only|only necessary( cookies)?|necessary only|essential only|allow necessary|continue without accepting|keeldu kõigist)$/i }).first()
        if (await refuse.isVisible().catch(() => false)) await refuse.click({ timeout: 1500 }).catch(() => {})
      }
      if (id === 'planradar-progress') await page.getByText('Only Necessary Cookies', { exact: true }).click({ timeout: 1500 }).catch(() => {})
      await page.waitForTimeout(850)
      if (evidence[id]) {
        const element = id === 'openspace-progress' ? page.getByAltText(evidence[id]).first() : page.getByText(evidence[id]).first()
        await element.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }), null, { timeout: 5000 })
        await page.waitForTimeout(1400)
      }
      const visibleText = await page.locator('body').innerText({ timeout: 3000 })
      if (visibleText.length < 120 || /just a moment|checking your browser|access denied/i.test(await page.title())) throw Error('Check response')
      const shot = await page.screenshot({ animations: 'disabled', timeout: 18000 })
      await sharp(shot).webp({ quality: 76 }).toFile(fileURLToPath(new URL(id + '.webp', import.meta.url)))
      console.log(id, page.url(), visibleText.replace(/\s+/g, ' ').slice(0, 600))
    } catch (error) {
      console.error(id, error.message)
      process.exitCode = 1
    } finally {
      await page.close()
    }
  }
}

try {
  await Promise.all([capture(), capture(), capture()])
} finally {
  await browser.close()
}
