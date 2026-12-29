// Independent cold loads, including actual public routes without credentials.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { findChrome } from '../../scripts/lib/fixtures.mjs'
import { statSync } from 'node:fs'

const origin = 'http://127.0.0.1:' + Number(process.env.ASTRA_V2_PORT || 5198)
const browser = await chromium.launch({executablePath: await findChrome(), args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const issues = []
const size = statSync(new URL('../../public/astra-v2/block.glb',import.meta.url)).size
assert.ok(size <= 600000)
try {
  for (const [path, selector] of [
    ['/w','main'],['/concept2/w','.b-add'],['/concept','.astra h1'],
    ['/concept2/owner?site=1','.b-model'],['/concept2/owner?site=2','.b-model'],
    ['/concept2','.b-hero'],
  ]) {
    const mobile = !path.endsWith('2') || path === '/concept2'
    const page = await browser.newPage({viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
      reducedMotion:'no-preference', locale:'et',hasTouch:mobile})
    page.setDefaultTimeout(60000)
    const paths = []
    page.on('pageerror', e => issues.push(path+' '+e.message))
    await page.route('**/*',r => {
      const u = new URL(r.request().url())
      paths.push(u.pathname)
      if (u.origin !== origin || u.pathname.startsWith('/api/') || r.request().method() !== 'GET') {
        issues.push(path+' '+u.pathname)
        return r.abort()
      }
      return r.continue()
    })
    await page.goto(origin+path)
    await page.waitForSelector(selector)
    if (path.endsWith('/w')) {
      if (path.includes('concept2')) await page.locator('.b-add').tap()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator('canvas').count(),0)
      assert.ok(!paths.some(u => /\.glb|\.ktx2|scene-|meshopt|housemodel|three-|\/astra-v2\/(hero|floor)/i.test(u)),path)
    }
    if (selector === '.b-model') {
      await page.waitForSelector('[data-render=webgl]')
      const large = path.endsWith('2')
      assert.equal(await page.locator('.b-inspector .b-pills button').count(),large?3:1)
      assert.equal(await page.locator('.b-levels button').count(),large?9:4)
      await page.locator('.b-levels button').last().click()
      assert.equal(await page.locator('.b-trades button').count(),6)
      await page.locator('.b-trades button').last().click()
      await page.waitForTimeout(500)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.b-reset').count(),0)
    }
    if (path === '/concept2') {
      await page.locator('.b-callout').click()
      await page.waitForSelector('[data-render=webgl]')
      assert.match(await page.locator('.b-record').innerText(),/75%/)
      assert.equal(await page.locator('.b-trades button').nth(2).getAttribute('aria-pressed'),'true')
      await page.keyboard.press('Escape')
      await page.locator('.b-tools select').selectOption('ru')
      await page.locator('.b-hero-actions .b-action').click()
      await page.waitForURL(origin+'/access')
      await page.getByRole('heading', { name:'Заявка на доступ' }).waitFor()
    }
    console.log(path, 'OK')
    await page.close()
  }
  console.log({size,issues})
  assert.deepEqual(issues,[])
} finally { await browser.close() }
