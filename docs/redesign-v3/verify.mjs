// Run from the repository root with a local preview of a fixture build on 5206.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { findChrome } from '../../scripts/lib/fixtures.mjs'

const file = name => fileURLToPath(new URL(name, import.meta.url))
const routes = { landing: '', worker: '/w', owner: '/owner', overview: '/owner', client: '/c' }
const origin = 'http://127.0.0.1:' + Number(process.env.ASTRA_V3_PORT || 5206)
const browser = await chromium.launch({ executablePath: await findChrome(), args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const errors = []
let checked = 0, pairs = 0, minimum = 21
mkdirSync(file('compare/'), { recursive: true })

// Computed text colours on the nearest opaque ancestor (the prototype has no text over photos).
function inspect() {
  const issues = []
  let min = 21
  function luminance(css) {
    return css.match(/[0-9.]+/g).slice(0, 3).map(x => x / 255)
      .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
      .reduce((a, x, i) => a + x * [.2126, .7152, .0722][i], 0)
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push('document overflow')
  for (const el of document.querySelectorAll('.bp3 *')) {
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height || el.closest('.f3-stack') || el.matches('.sr-only, option, optgroup')) continue
    if (el.closest('.site-loop svg')) {
      if (el.matches('text') && el.parentElement.getAttribute('opacity') !== '0') {
        const { a, b } = el.getScreenCTM()
        if (parseFloat(getComputedStyle(el).fontSize) * Math.hypot(a,b) < 16.999) issues.push('animation type ' + el.textContent)
      }
      continue
    }
    if (el.closest('.dwg')) {
      if (el.matches('text')) {
        const { a, b } = el.getScreenCTM()
        if (parseFloat(getComputedStyle(el).fontSize) * Math.hypot(a,b) < 17) issues.push('diagram lettering')
      }
      continue
    }
    if (rect.left < -1 || rect.right > innerWidth + 1) issues.push('overflow ' + el.outerHTML.slice(0, 70))
    if (el.matches('button,a') && innerWidth < 1000 && Math.min(rect.width, rect.height) < 24)
      issues.push('target ' + el.outerHTML.slice(0, 70))
    if (el.matches('img') && !el.naturalWidth) issues.push('image ' + el.src)
    if (!Array.from(el.childNodes).some(n => n.nodeType === 3 && n.nodeValue.trim())) continue
    const style = getComputedStyle(el)
    if (parseFloat(style.fontSize) < 17 || parseFloat(style.fontWeight) > 500) issues.push('type ' + el.textContent)
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) issues.push('clipped ' + el.outerHTML.slice(0, 70))
    let bg = el
    while (getComputedStyle(bg).backgroundColor === 'rgba(0, 0, 0, 0)') bg = bg.parentElement
    const a = luminance(style.color), b = luminance(getComputedStyle(bg).backgroundColor)
    const contrast = (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
    if (contrast < 4.5) issues.push('contrast ' + contrast + ' ' + el.textContent)
    min = Math.min(min, contrast)
  }
  return { issues, min }
}

async function scenario(width, lang, theme) {
  const viewport = { width, height: width === 1440 ? 900 : 844 }
  const ctx = await browser.newContext({ viewport, locale: lang, colorScheme: theme, hasTouch: width < 1000, reducedMotion: 'reduce' })
  const key = [lang, theme, width].join('-')
  const page = await ctx.newPage()
  page.setDefaultTimeout(100000)
  const urls = []
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url())
    urls.push(u.pathname)
    if (u.origin === origin && !u.pathname.startsWith('/api/') && r.request().method() === 'GET') return r.continue()
    errors.push(key + ' unexpected network ' + u.pathname)
    return r.abort()
  })
  page.on('pageerror', e => errors.push(key + ' ' + e.message))
  const check = async (name, capture = true) => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(img => img.decode()))
    })
    const { issues, min } = await page.evaluate(inspect)
    minimum = Math.min(minimum, min)
    errors.push(...issues.map(s => key + ' ' + name + ' ' + s))
    checked++
    if (lang === 'en' || !capture || process.argv.includes('--no-capture')) return
    const id = name + '-' + key + '.webp'
    if (width === 360 && !['worker', 'report'].includes(name)) return
    const old = '../redesign-2027-astra/'
    const before = readFileSync(file(old + 'audit/' + (name === 'landing' ? 'prod-' : '') + id))
    const v2 = await sharp(file('../redesign-v2/compare/' + id)).extract({ left: width*2 + 32, top: 0, ...viewport }).png().toBuffer()
    const after = await page.screenshot({ animations: 'disabled' })
    await sharp({ create: { width: width * 3 + 32, height: viewport.height, channels: 3, background: '#8a908e' } })
      .composite([before, v2, after].map((input,i) => ({ input, left: i * (width + 16), top: 0 })))
      .webp({ quality: 91 }).toFile(file('compare/' + id))
    pairs++
  }
  const go = async name => {
    urls.length = 0
    await page.goto(origin + '/concept3' + routes[name] + '?lang=' + lang + '&theme=' + theme + (name === 'overview' ? '&site=0' : ''))
    await page.waitForSelector('.bp3[lang="' + lang + '"][data-mode="' + theme + '"] h1')
    if (name === 'overview') await page.waitForSelector('[data-render=webgl]')
    await check(name)
  }
  const click = async s => page.locator(s).first().click()
  const escape = () => page.keyboard.press('Escape')
  const scroll = s => page.locator(s).first().evaluate(el => el.scrollIntoView())
  const solo = async (label, fullPage = false) => {
    if (lang !== 'ru' || theme !== 'light' || process.argv.includes('--no-capture')) return
    await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())))
    await sharp(await page.screenshot({ fullPage })).webp({quality:87}).toFile(file('compare/v3-' + label + '-' + width + '.webp'))
  }
  try {
    if (width !== 360 && !process.argv.includes('--reports-only')) {
      await go('landing')
      assert.equal(await page.locator('a[href="/access"]').count(), 3)
      assert.equal(await page.locator('.f3-hero-actions .f3-text').count(), 1)
      assert.ok(!urls.some(url => url.endsWith('.glb')), 'model fetched at first paint')
      if (width < 1000) {
        await click('.f3-menu')
        await check('menu', false)
        await escape()
      }
      await scroll('#how')
      await page.waitForSelector('.f3-loop-control[aria-pressed=true]')
      await page.waitForFunction(()=>document.querySelector('.site-loop svg')?.textContent.includes('75%'))
      assert.match(await page.locator('.site-loop svg').textContent(), /75%/)
      assert.equal(await page.locator('[data-layer=actors] > g').count() > 0,true)
      await check('how')
      await scroll('#building')
      await page.waitForSelector('[data-render=webgl]')
      await solo('landing', true)
      await scroll('#price')
      await solo('price')
      const ranges = page.locator('.f3-calc input')
      await ranges.last().press('End')
      await ranges.first().press('End')
      assert.match(await page.locator('.f3-sum strong').innerText(),/99[.,]00/)
      await ranges.last().press('Home')
      assert.match(await page.locator('.f3-sum strong').innerText(),/^0[.,]00/)
      assert.equal(await page.locator('#faq details').count(), 8)
      await page.locator('details').evaluateAll(nodes => nodes.forEach(n => { n.open = true }))
      await page.waitForSelector('.dwg')
      assert.equal(await page.locator('.dwg').count(),6)
      await check('expanded', false)
      await page.goto(origin+'/concept3/palettes?lang='+lang+'&theme='+theme)
      await page.waitForSelector('.f3-variants')
      assert.equal(await page.locator('.f3-variants section').count(),3)
      await check('palettes', false)
      await solo('palettes', true)
      await go('overview')
      assert.match(await page.locator('.f3-record').innerText(), /75%/)
      await scroll('.f3-explorer')
      const canvas = page.locator('canvas')
      if (width < 1000) await canvas.tap()
      else await canvas.click()
      await page.waitForSelector('.f3-trades [aria-pressed=true]')
      await escape()
      assert.equal(await page.locator('.f3-reset').count(), 0)
      const fourth = page.locator('.f3-levels button').nth(3)
      await fourth.press('Enter')
      await page.waitForSelector('.f3-reset')
      await scroll('.f3-explorer')
      await solo('floor')
      await fourth.click()
      assert.equal(await page.locator('.f3-reset').count(),0)
      await page.locator('.f3-pills button').first().click()
      await page.locator('.f3-trades button').nth(2).click()
      assert.match(await page.locator('.f3-record').innerText(), /75%/)
      await check('selection',false)
      await escape()
      await go('client')
      assert.doesNotMatch(await page.locator('main').innerText(), /75%|Mart Sepp/)
      assert.ok(!urls.some(u=>/glass-demo|railing-demo/.test(u)))
      await click('.f3-feed button')
      await page.waitForSelector('dialog[open]')
      await check('zoom', false)
      await escape()
      await page.locator('.f3-pills button').nth(1).click()
      assert.doesNotMatch(await page.locator('.f3-feed').innerText(), /75%/)
      await page.locator('.f3-client-view .f3-pills').last().locator('button').nth(1).click()
      await page.waitForSelector('.f3-floor-summary')
      assert.equal(await page.locator('.f3-floor-summary .f3-line').count(),2)
      await check('b3',false)
      await solo('b3')
    }
    await go('worker')
    assert.ok(await page.locator('.f3-worker .f3-action').isDisabled())
    assert.equal(await page.locator('.f3-choice select').count(),3)
    const h = await page.locator('.f3-worker .f3-pills button').first().evaluate(b=>b.getBoundingClientRect().height)
    assert.ok(h>=56)
    await click('.f3-sample')
    await check('report')
    assert.ok(!urls.some(u => /scene-|housemodel|three-|\.glb|\/astra-v2\/(hero|floor)/i.test(u)), '3D on worker')
    await click('.f3-worker .f3-action')
    await page.waitForSelector('h2[role=status]')
    await check('sent',false)
    if (width !== 360) {
      await click('.f3-worker a')
      await page.waitForSelector('.f3-attention')
      await check('owner')
      await click('.f3-attention .f3-text')
      assert.equal(await page.locator('.f3-request').count(),2)
      await click('.f3-request button')
      await page.waitForSelector('dialog[open]')
      assert.match(await page.locator('dialog').innerText(), /15:10/)
      await check('review')
      await page.locator('dialog summary').click()
      assert.match(await page.locator('dialog details').innerText(),/14:30/)
      await click('dialog .f3-action')
      await page.waitForSelector('.f3-success')
      await check('approved', false)
      await click('.f3-heading a')
      await page.waitForSelector('.f3-feed')
      assert.match(await page.locator('.f3-feed button').first().innerText(), /75%/)
      assert.equal(await page.locator('.f3-feed img[src*="glass-demo"]').count(),1)
      await click('.f3-tools button')
      const next = theme === 'dark' ? 'light' : 'dark'
      await page.waitForSelector('.bp3[data-mode="' + next + '"]')
      assert.equal(new URL(page.url()).searchParams.get('theme'), next)
    }
    console.log(key, { errors: errors.length, minimum })
    if (errors.length) console.log(errors.slice(0,8))
  } finally { await ctx.close() }
}

async function fallback(weak) {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const paths = []
  await page.route('**/*',r => {
    const u = new URL(r.request().url())
    paths.push(u.pathname)
    return u.origin === origin && !u.pathname.startsWith('/api/') ? r.continue() : r.abort()
  })
  if (weak) await page.addInitScript(() => Object.defineProperty(navigator,'hardwareConcurrency',{value:2}))
  else await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.goto(origin + '/concept3/owner?site=0&lang=ru')
  await page.waitForSelector('[data-render=poster]')
  assert.ok(!paths.some(u => u.endsWith('.glb')))
  if (weak) assert.ok(!paths.some(u => u.includes('scene-')))
  await page.locator('.f3-levels button').nth(1).tap()
  await page.waitForSelector('.f3-stack img[data-active=true]')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.f3-reset').count(),0)
  await page.close()
}

try {
  for (const width of [390,1440,360]) for (const lang of ['ru','et','en']) for (const theme of ['light','dark']) {
    if (!process.env.FILTER || new RegExp(process.env.FILTER).test([lang,theme,width].join('-'))) await scenario(width,lang,theme)
  }
  await fallback(true)
  await fallback(false)
  console.log({ checked, comparisons:pairs, minimum, errors:errors.slice(0,16) })
  assert.equal(errors.length,0)
} finally { await browser.close() }
