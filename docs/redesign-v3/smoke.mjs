import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { findChrome } from '../../scripts/lib/fixtures.mjs'

const origin = 'http://127.0.0.1:' + Number(process.env.ASTRA_V3_PORT || 5206)
const browser = await chromium.launch({ executablePath: await findChrome() })
const page = await browser.newPage({ viewport: { width: 390, height: 675 }, serviceWorkers:'block' })
page.setDefaultTimeout(90000)
const paths = [], errors = []
await page.route('**/*', route => {
  const request = route.request()
  const u = new URL(request.url())
  paths.push(u.pathname)
  if (u.origin === origin && request.method() === 'GET' && !u.pathname.startsWith('/api/')) return route.continue()
  errors.push('Request outside local demo ' + u.pathname)
  return route.abort()
})
page.on('pageerror', e => errors.push(e.message))
const go = async route => {
  paths.length = 0
  await page.goto(origin+'/concept3'+route+(route.includes('?')?'&':'?')+'lang=ru&theme=light')
  await page.waitForSelector('.bp3 h1')
}
const click = selector => page.locator(selector).first().click()
const snap = async name => {
  const buf = await page.locator('.site-loop').screenshot()
  await sharp(buf).webp({quality:92}).toFile(fileURLToPath(new URL('compare/v3-'+name+'.webp', import.meta.url)))
}
const scrub = page.locator('.f3-scrub')
const advance = async () => {
  const v = await scrub.inputValue()
  await page.waitForFunction(t => document.querySelector('.f3-scrub').value !== t, v)
}
const still = async () => {
  await page.waitForTimeout(600)
  const v = await scrub.inputValue()
  await page.waitForTimeout(450)
  assert.equal(await scrub.inputValue(),v)
}
try {
  await go('')
  await page.waitForSelector('.f3-still')
  assert.ok(!paths.some(s => /SiteLoop-|\.glb/i.test(s)))
  await page.locator('#how').evaluate(n => n.scrollIntoView())
  await advance()
  await click('.f3-loop-control')
  await still()
  await click('.f3-loop-control')
  await advance()
  await page.evaluate(() => window.scrollTo(0,0))
  await still()
  await page.setViewportSize({width:1440,height:900})
  await page.locator('#how').evaluate(n => n.scrollIntoView())
  await advance()
  for (const [at,name] of [[5,'install'],[9.5,'camera'],[12.4,'submit']]) {
    await scrub.fill(String(at))
    await still()
    await snap(name)
  }
  const crane = page.locator('[data-layer=crane] rect').first()
  const wall = await crane.getAttribute('fill')
  await page.locator('.f3-tools button').first().evaluate(button => button.click())
  await page.waitForFunction(value => document.querySelector('[data-layer=crane] rect')?.getAttribute('fill') !== value,wall)
  await still()
  assert.equal(await scrub.inputValue(),'12.4')
  assert.notEqual(await crane.getAttribute('fill'),wall)
  console.log('SiteLoop deferred, active, paused offscreen and manually, resumed, scrubbed and recoloured')
  await page.setViewportSize({width:360,height:844})
  await go('/w')
  const demo = page.locator('.f3-sample')
  await demo.scrollIntoViewIfNeeded()
  assert.ok((await demo.boundingBox()).height >= 60)
  assert.equal(await demo.evaluate(el => {
    const {x,y,width,height} = el.getBoundingClientRect()
    return [-22,0,22].every(dx => [-24,0,24].every(dy =>
      el.contains(document.elementFromPoint(x+width/2+dx,y+height/2+dy))))
  }),true)
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad') })
  await page.waitForSelector('[role=alert]')
  await input.setInputFiles('public/astra-v2/balcony-demo.webp')
  await page.waitForSelector('.f3-add img[src^="data:"]')
  await click('.f3-worker .f3-action')
  await click('.f3-worker a')
  await click('.f3-request button')
  await page.waitForSelector('dialog img[src^="data:"]')
  await click('dialog summary')
  await page.waitForSelector('dialog details img[src*="glass-demo"]')
  await click('dialog .f3-action')
  await click('.f3-logo')
  await page.waitForSelector('.f3-proof .confirmed')
  await page.waitForSelector('.f3-proof img[src^="data:"]')
  assert.doesNotMatch(await page.locator('.f3-proof').innerText(),/40%/)
  await page.goBack()
  await click('.f3-menu')
  await click('nav a[href^="/concept3/w"]')
  await click('.f3-sample')
  await click('.f3-worker .f3-action')
  await click('.f3-worker a')
  const publish = '.f3-attention .f3-line button'
  await page.waitForSelector(publish)
  await click('.f3-heading a')
  assert.match(await page.locator('.f3-feed button').first().innerText(),/75%/)
  await page.goBack()
  await click(publish)
  await click('dialog .f3-action')
  await click('.f3-heading a')
  assert.match(await page.locator('.f3-feed button').first().innerText(),/100%/)
  await page.goBack()
  await click('.f3-request button')
  await click('dialog .f3-action')
  await click('.f3-heading a')
  await page.waitForSelector('.f3-feed img[src*="railing-demo"]')
  assert.equal(new URL(page.url()).searchParams.get('section'),'B')
  assert.equal(new URL(page.url()).searchParams.get('floor'),'3')
  console.log('Local photo, history, landing, manual publication, B/3')
  for (const [site,levels] of [[1,4],[2,9]]) {
    await go('/owner?site='+site)
    assert.equal(await page.locator('.f3-levels button').count(),levels)
    await page.locator('.f3-levels button').last().click()
    await page.waitForSelector('.f3-reset')
  }
  assert.deepEqual(errors,[])
  console.log('Other buildings and network passed')
} finally { await browser.close() }
