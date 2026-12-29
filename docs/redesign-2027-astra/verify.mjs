// Run from the repository root with a local preview of a fixture build on 5194.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { findChrome } from '../../scripts/lib/fixtures.mjs'

const file = name => fileURLToPath(new URL(name, import.meta.url))
const routes = { landing: '', worker: '/w', owner: '/owner', overview: '/overview', client: '/c' }
const origin = 'http://127.0.0.1:' + Number(process.env.ASTRA_PORT || 5194)
const browser = await chromium.launch({ executablePath: await findChrome() })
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
  for (const el of document.querySelectorAll('.astra *')) {
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) continue
    if (rect.left < -1 || rect.right > innerWidth + 1) issues.push('overflow ' + el.outerHTML.slice(0, 70))
    if (el.matches('button,a') && innerWidth < 1000 && Math.min(rect.width, rect.height) < 47.99)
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
    if (!capture || process.argv.includes('--no-capture')) return
    const id = name + '-' + key + '.webp'
    if (width === 360 && !['worker', 'report'].includes(name)) return
    const before = readFileSync(file('audit/' + id))
    const after = await page.screenshot({ animations: 'disabled' })
    await sharp({ create: { width: width * 2 + 16, height: viewport.height, channels: 3, background: '#8a908e' } })
      .composite([{ input: before, left: 0, top: 0 }, { input: after, left: width + 16, top: 0 }])
      .webp({ quality: 91 }).toFile(file('compare/' + id))
    pairs++
  }
  const goto = async name => {
    urls.length = 0
    await page.goto(origin + '/concept' + routes[name] + '?lang=' + lang + '&theme=' + theme)
    await page.waitForSelector('.astra[lang="' + lang + '"][data-mode="' + theme + '"] h1')
    await check(name)
  }
  try {
    await goto('landing')
    if (width < 1000) {
      await page.locator('.a-menu').click()
      await check('menu', false)
      await page.keyboard.press('Escape')
    }
    await page.locator('#how').evaluate(el => el.scrollIntoView())
    await check('how')
    await goto('overview')
    assert.equal(await page.locator('.a-stage').count(), 7)
    await goto('client')
    assert.equal(await page.locator('.a-value').innerText(), '72%')
    assert.doesNotMatch(await page.locator('main').innerText(), /90%|Mart Kask/)
    await page.locator('.a-gallery button').first().click()
    await page.waitForSelector('dialog[open]')
    await check('zoom', false)
    await page.keyboard.press('Escape')
    await goto('worker')
    await page.locator('.a-add').click()
    await check('report')
    assert.ok(!urls.some(url => /astra\/|housemodel|three-|\.glb|\.mp4/i.test(url)), '3D or video on worker')
    await page.locator('.a-field .a-btn').click()
    await check('sent', false)
    await page.locator('.a-field a').click()
    await page.waitForSelector('.a-queue')
    await check('owner')
    await page.locator('.a-queue button').click()
    await page.waitForSelector('dialog[open]')
    await check('review')
    await page.locator('dialog .a-btn').click()
    await page.waitForSelector('[role=status]')
    await check('approved', false)
    await page.locator('.a-heading a').click()
    const card = page.locator('.a-gallery button').first()
    await card.waitFor()
    assert.match(await card.innerText(), /90%/)
    assert.equal(await page.locator('.a-value').innerText(), '94%')
    await page.locator('.a-tools button').first().click()
    await page.locator('.a-tools button').nth(1).click()
    assert.notEqual(await page.locator('.astra').getAttribute('lang'), lang)
    assert.notEqual(await page.locator('.astra').getAttribute('data-mode'), theme)
    console.log(key, 'OK')
  } finally { await ctx.close() }
}

try {
  for (const width of [390, 1440, 360]) for (const lang of ['ru', 'et']) for (const theme of ['light', 'dark']) {
    await scenario(width, lang, theme)
  }
  console.log({ checked, pairs, minimum, errors })
  assert.deepEqual(errors, [])
} finally { await browser.close() }
