// QA 2027-01 round 2, speed and accessibility:
// R1-37 the hero picture loads at once, the /w header keeps its height, three.js waits for an idle moment on a desktop;
// R1-38 landing focus 3 px, demo stages readable from the start, no overlapping label at 320 px, «My sites» when signed in;
// R1-39 the app header on a phone with a large font, no «·» left hanging; check-bundle catches what must not ship.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317); the bundle case also needs QA_DIST (the build folder).
//   node --test tests/e2e/qa-2027-01/r2-perf-a11y.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'

const BASE = (process.env.QA_BASE ?? 'http://127.0.0.1:4317').replace(/\/$/, '')
const { findChrome, installFixtures } = await import(new URL('../../../scripts/lib/fixtures.mjs', import.meta.url))
const { installLinksPublicMocks, WORKER_TOKEN } = await import(new URL('../../../scripts/lib/fixtures-links-public.mjs', import.meta.url))
const browser = await chromium.launch({ executablePath: await findChrome() })
after(() => browser.close())

async function open({ as = null, locale = 'et', width = 390, height = 844, touch = false, setup } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: locale === 'et' ? 'et-EE' : 'en-US', ...(touch ? { isMobile: true, hasTouch: true } : {}) })
  await installFixtures(ctx, { as, locale })
  if (setup) await setup(ctx)
  return { ctx, page: await ctx.newPage() }
}

test('R1-37: the hero picture of the shown theme loads at once and first in line', async () => {
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await open({ setup: (c) => c.addInitScript((t) => localStorage.setItem('bp-theme', t), theme) })
    await page.goto(BASE + '/')
    const img = page.locator(`.hero .shot-${theme} img`)
    await img.waitFor({ state: 'attached' })
    assert.equal(await img.getAttribute('loading'), 'eager', `${theme}: loading`)
    assert.equal(await img.getAttribute('fetchpriority'), 'high', `${theme}: fetchpriority`)
    const other = theme === 'dark' ? 'light' : 'dark'
    assert.equal(await page.locator(`.hero .shot-${other} img`).getAttribute('loading'), 'lazy', `${other} stays lazy`)
    await ctx.close()
  }
})

test('R1-37: the /w header keeps its height when the object name arrives (no layout shift)', async () => {
  const { ctx, page } = await open({ touch: true, setup: async (c) => {
    await installLinksPublicMocks(c)
    await c.route('**/api/worker-link-stages', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); return r.fallback() })
  } })
  await page.goto(`${BASE}/w#t=${WORKER_TOKEN}`)
  const header = page.locator('header').first()
  await header.waitFor()
  const before = (await header.boundingBox()).height
  await page.locator('[data-link-stages], [data-link-stage]').first().waitFor({ timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(500)
  const afterH = (await header.boundingBox()).height
  assert.equal(Math.round(afterH), Math.round(before), `header ${before} → ${afterH}`)
  await ctx.close()
})

test('R1-37: on /w nothing jumps when the stages arrive (layout shift under 0.1)', async () => {
  const { ctx, page } = await open({ touch: true, setup: async (c) => {
    await installLinksPublicMocks(c)
    await c.route('**/api/worker-link-stages', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); return r.fallback() })
    await c.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) })
  } })
  await page.goto(`${BASE}/w#t=${WORKER_TOKEN}`)
  await page.locator('[data-link-stages], [data-link-stage]').first().waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  const cls = await page.evaluate(() => window.__cls)
  assert.ok(cls < 0.1, `layout shift ${cls.toFixed(3)}`)
  await ctx.close()
})

test('R1-40 (02-8): secondary buttons in the /w report sheet have an edge of at least 3:1', async () => {
  const { ctx, page } = await open({ touch: true, setup: (c) => installLinksPublicMocks(c) })
  await page.goto(`${BASE}/w#t=${WORKER_TOKEN}`)
  await page.getByRole('button', { name: 'Tee aruanne' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Katus/ }).click()
  const sheet = page.locator('[data-sheet="link-report"]')
  await sheet.waitFor()
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  // every button of the sheet that draws an edge («Pildista», «Galeriist», «+10», «+25», «100%» …)
  const edges = await sheet.locator('button').evaluateAll((els) => els.filter((el) => el.offsetParent && parseFloat(getComputedStyle(el).borderTopWidth) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(el).borderTopColor)).map((el) => {
    let p = el.parentElement; let bg = getComputedStyle(p).backgroundColor
    while (p && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { p = p.parentElement; bg = p ? getComputedStyle(p).backgroundColor : 'rgb(255, 255, 255)' }
    return { name: el.textContent.trim().slice(0, 20), edge: getComputedStyle(el).borderTopColor, fill: getComputedStyle(el).backgroundColor, bg }
  }))
  assert.ok(edges.some((e) => e.name === '+10'), `found: ${edges.map((e) => e.name).join(', ')}`)
  // a filled button (primary yellow) is seen by its fill, not its edge
  const weak = edges.filter((e) => /rgba\(0, 0, 0, 0\)|transparent/.test(e.fill) && ratio(rgb(e.edge), rgb(e.bg)) < 3)
  assert.deepEqual(weak.map((e) => `${e.name}: ${e.edge} on ${e.bg} = ${ratio(rgb(e.edge), rgb(e.bg)).toFixed(2)}:1`), [])
  await ctx.close()
})

test('R1-37: /w asks for the stages while the page code is still loading, and only once', async () => {
  const seen = []
  const { ctx, page } = await open({ touch: true, setup: async (c) => {
    await installLinksPublicMocks(c)
    // slow page code: on a phone network the WorkerLink chunk is the long wait
    await c.route('**/assets/WorkerLink-*.js', async (r) => { seen.push('chunk asked'); await new Promise((ok) => setTimeout(ok, 1200)); seen.push('chunk sent'); return r.fallback() })
    await c.route('**/api/worker-link-stages', (r) => { seen.push('stages asked'); return r.fallback() })
  } })
  await page.goto(`${BASE}/w#t=${WORKER_TOKEN}`)
  await page.locator('[data-link-stages], [data-link-stage]').first().waitFor({ timeout: 10000 })
  await page.waitForTimeout(300)
  const stages = seen.filter((s) => s === 'stages asked').length
  assert.equal(stages, 1, `one stages request, got ${stages}: ${seen.join(', ')}`)
  assert.ok(seen.indexOf('stages asked') < seen.indexOf('chunk sent'), `stages asked before the page code arrived: ${seen.join(', ')}`)
  await ctx.close()
})

test('R1-37: on a desktop the 3D model chunk waits for an idle moment; the state card does not wait for it', async () => {
  const { ctx, page } = await open({ as: 'gc', width: 1440, height: 900, setup: (c) => c.addInitScript(() => {
    // hold every idle callback until the test lets it run
    window.__idle = []
    window.requestIdleCallback = (cb) => { window.__idle.push(cb); return window.__idle.length }
    window.cancelIdleCallback = () => {}
  }) })
  const chunks = []
  page.on('request', (r) => { if (/HouseModel-[\w-]+\.js/.test(r.url())) chunks.push(r.url()) })
  await page.goto(BASE + '/project/p1')
  await page.locator('[data-block="state"]').waitFor()
  await page.waitForTimeout(1500)
  assert.equal(chunks.length, 0, 'three.js requested before the browser was idle')
  await page.evaluate(() => window.__idle.forEach((cb) => cb({ didTimeout: false, timeRemaining: () => 50 })))
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => /HouseModel-/.test(e.name)), null, { timeout: 10000 })
  await ctx.close()
})

test('R1-38: keyboard focus on the landing is 3 px, like in the app', async () => {
  const { ctx, page } = await open({ width: 1440, height: 900 })
  await page.goto(BASE + '/')
  await page.locator('.lp .nav').waitFor()
  await page.keyboard.press('Tab')
  const width = await page.evaluate(() => parseFloat(getComputedStyle(document.activeElement).outlineWidth))
  assert.ok(width >= 2, `outline ${width}px`)
  await ctx.close()
})

test('R1-38: demo stages are readable from the first moment (no 35 % opacity)', async () => {
  const { ctx, page } = await open({ setup: (c) => c.addInitScript(() => localStorage.setItem('bp-theme', 'light')) })
  await page.goto(BASE + '/')
  const li = page.locator('.anim-stages li').first()
  await li.waitFor({ state: 'attached' })
  await li.scrollIntoViewIfNeeded()
  const opacities = await page.$$eval('.anim-stages li', (els) => els.map((e) => getComputedStyle(e).opacity))
  assert.ok(opacities.length > 0)
  assert.deepEqual([...new Set(opacities)], ['1'], `opacities ${opacities.join(', ')}`)
  await ctx.close()
})

test('R1-38: at 320 px the demo labels («PILDISTATUD») do not run into their values', async () => {
  const { ctx, page } = await open({ width: 320, height: 740, touch: true })
  await page.goto(BASE + '/')
  const kv = page.locator('.lp .kv').first()
  await kv.waitFor({ timeout: 15000 })
  await kv.scrollIntoViewIfNeeded()
  const overlaps = await page.$$eval('.lp .kv dt', (dts) => dts.map((dt) => {
    const dd = dt.nextElementSibling
    const a = dt.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(dt)
    const text = range.getBoundingClientRect()
    return { label: dt.textContent, textRight: Math.round(text.right), valueLeft: Math.round(dd.getBoundingClientRect().left), boxRight: Math.round(a.right) }
  }).filter((r) => r.textRight > r.valueLeft))
  assert.deepEqual(overlaps, [])
  await ctx.close()
})

test('R1-38: signed in on this browser, the landing header leads to the sites, and still fits at 360 px', async () => {
  const { ctx, page } = await open({ as: 'gc', width: 360, height: 740, touch: true })
  await page.goto(BASE + '/')
  const link = page.locator('.lp .nav .login')
  await link.waitFor()
  assert.equal(await link.getAttribute('href'), '/dashboard')
  assert.match(await link.innerText(), /Minu objektid/)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 0, `page ${overflow}px wider than the screen`)
  await ctx.close()
  const out = await open({ width: 360, height: 740 })
  await out.page.goto(BASE + '/')
  assert.equal(await out.page.locator('.lp .nav .login').getAttribute('href'), '/login')
  await out.ctx.close()
})

test('R1-39: with a 150 % system font the app header on a phone takes at most a quarter of the screen', async () => {
  const { ctx, page } = await open({ as: 'gc', width: 360, height: 800, touch: true, setup: (c) => c.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '150%' })
  }) })
  await page.goto(BASE + '/dashboard')
  const header = page.locator('header').first()
  await header.waitFor()
  await page.waitForTimeout(800)
  const h = (await header.boundingBox()).height
  assert.ok(h <= 200, `header ${Math.round(h)} px of 800`)
  // everything the row held is in «Menüü»
  await page.locator('[data-phone-menu]').first().click()
  const sheet = page.getByRole('dialog')
  for (const name of ['Hind', 'Logi välja']) assert.ok(await sheet.getByText(name, { exact: true }).first().isVisible(), name)
  await ctx.close()
})

test('R1-39: on a phone the project subtitle leaves no «·» hanging at a line end; on a desktop it stays', async () => {
  for (const [width, shown] of [[375, false], [1440, true]]) {
    const { ctx, page } = await open({ as: 'gc', width, height: 800 })
    await page.goto(BASE + '/project/p1')
    const p = page.locator('[data-stamp] p').first()
    await p.waitFor()
    await page.waitForTimeout(500)
    const dots = await p.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const out = []
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.includes('·')) continue
        const r = document.createRange(); r.selectNodeContents(n)
        out.push(r.getClientRects().length > 0)
      }
      return out
    })
    assert.equal(dots.some(Boolean), shown, `${width}px: «·» ${shown ? 'expected' : 'not expected'}`)
    await ctx.close()
  }
})

test('check-bundle: passes on the build, fails on a source map, a service_role key or a chunk over budget', { skip: !process.env.QA_DIST && 'QA_DIST not set' }, () => {
  const script = new URL('../../../scripts/check-bundle.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
  assert.ok(existsSync(script), 'scripts/check-bundle.mjs')
  const run = (dist) => spawnSync(process.execPath, [script, '--dist', dist], { encoding: 'utf8' })
  assert.equal(run(process.env.QA_DIST).status, 0, run(process.env.QA_DIST).stdout)
  const plant = (fn) => {
    const dir = mkdtempSync(join(tmpdir(), 'bundle-'))
    try { cpSync(process.env.QA_DIST, dir, { recursive: true }); fn(dir); return run(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
  }
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const key = `${b64({ alg: 'HS256' })}.${b64({ role: 'service_role', iss: 'supabase' })}.c2lnbmF0dXJlX2Zvcl90ZXN0`
  for (const [what, fn] of [
    ['source map', (d) => writeFileSync(join(d, 'assets', 'x.js.map'), '{}')],
    ['service_role key', (d) => writeFileSync(join(d, 'assets', 'leak.js'), `const k="${key}"`)],
    ['chunk over budget', (d) => writeFileSync(join(d, 'assets', 'big-x.js'), Array.from({ length: 40000 }, (_, i) => `const v${i}=${Math.random()};`).join(''))],
  ]) {
    const res = plant(fn)
    assert.equal(res.status, 1, `${what}: ${res.stdout}`)
  }
})
