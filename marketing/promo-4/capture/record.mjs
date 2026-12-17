// Records owner and client paths of a local fixture build for promos 1, 3 and 4.
//
//   node capture/record.mjs <base-url: https://build-proof-three.vercel.app with capture/https-proxy.mjs running> <en|et> <scenario[,scenario…]> [out-dir]
//
// Scenarios (see SCENARIOS below): dash-m, links-m, client-m, day-d, day-m.
// Each writes rec/<scenario>-<lang>.mp4 (30 fps, ×2 on phones) and a .json with
// tap centres (CSS px), marks and times in recording seconds. The app runs
// unchanged; Supabase and /api/* answer from fixtures in the ad's language.
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installFixtures } from './fixtures-promo.mjs'
import { FRAME_PHOTO, ROOF_PHOTO } from './photos.mjs'

const [base = 'http://localhost:4340', lang = 'en', list = 'dash-m', outArg = 'rec'] = process.argv.slice(2)
const out = resolve(outArg)
const repo = fileURLToPath(new URL('../../../', import.meta.url))
const L = JSON.parse(readFileSync(join(repo, `src/i18n/locales/${lang}.json`), 'utf8'))
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'

const COPY = {
  en: { voru: 'Võru, Jüri 8 · roof renovation', client: 'Kaido Mänd', workers: ['Toomas Viik', 'Mart Sepp'] },
  et: { voru: 'Võru, Jüri 8 · katuse remont', client: 'Kaido Mänd', workers: ['Toomas Viik', 'Mart Sepp'] },
}[lang]
const D = 864e5, now = Date.now()
const iso = (ms) => new Date(ms).toISOString()
// looks like a real link token; a fixture value, not a secret
const CLIENT_TOKEN = 'q7Xk2mB9vR4tLw8NcZ1pF6hJ3sDy0aEuG5oT'
const CLIENT_VIEW = {
  project_id: 'p3', project_name: COPY.voru, disclaimer: 'client.disclaimer.percentNotPayment',
  stages: [
    { stage_id: 'p3-s0', name: 'Фундамент', confirmed_percent: 100, updated_at: iso(now - 12 * D), photos: [{ path: 'p3/a.jpg', url: '/fixture-photos/frame.jpg' }] },
    { stage_id: 'p3-s1', name: 'Каркас', confirmed_percent: 100, updated_at: iso(now - 6 * D), photos: [{ path: 'p3/b.jpg', url: '/fixture-photos/frame.jpg' }] },
    { stage_id: 'p3-s2', name: 'Кровля', confirmed_percent: 70, updated_at: iso(now - 2 * 3600e3), photos: [{ path: 'p3/c.jpg', url: '/fixture-photos/roof.jpg' }] },
  ],
}

async function mocks(ctx, photos) {
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await ctx.route('**/fixture-photos/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: readFileSync(r.request().url().includes('frame') ? photos.frame : photos.roof) }))
  const link = (id, name, created, used) => ({ id, project_id: 'p3', display_name: name, created_at: iso(now - created * D), expires_at: iso(now + (30 - created) * D), revoked_at: null, last_used_at: used == null ? null : iso(now - used * D) })
  const store = { worker: [link('wl1', COPY.workers[0], 6, 0.2), link('wl2', COPY.workers[1], 3, 1)], client: [] }
  let seq = 0
  const handle = (kind) => async (route) => {
    const body = route.request().postDataJSON() ?? {}
    if (body.action === 'list') return json(route, { links: store[kind] })
    if (body.action === 'create') {
      seq += 1
      const row = { ...link(`${kind[0]}l-new-${seq}`, body.display_name, 0, null), expires_at: body.expires_at }
      store[kind].unshift(row)
      return json(route, { link_id: row.id, token: CLIENT_TOKEN, display_name: row.display_name, expires_at: row.expires_at }, 201)
    }
    return json(route, { error: 'invalid_action' }, 400)
  }
  await ctx.route('**/api/worker-links', handle('worker'))
  await ctx.route('**/api/client-links', handle('client'))
  await ctx.route('**/api/client-visibility', (r) => json(r, { updated: true }))
  await ctx.route('**/api/client-view', (r) => json(r, CLIENT_VIEW))
}

// ---- scenarios ----------------------------------------------------------------
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const row = (page, text) => page.locator('a, button').filter({ hasText: text, visible: true }).first()

const SCENARIOS = {
  // promo 1: owner list on a phone, then the urgent issue of Elva
  'dash-m': { device: PHONE, as: 'gc', start: '/dashboard', steps: async (s) => {
    await s.wait(3.2)
    await s.tap(s.page.locator('a, button').filter({ hasText: /Elva/ }).first(), 'attention')
    await s.settle()
    await s.mark('elva')
    await s.wait(1.2)
    await s.scrollTo(s.page.getByText(L.issues?.title ?? 'Open issues').first(), 'issues')
    await s.wait(2.5)
  } },
  // promo 3: owner creates a client link and copies it
  'links-m': { device: PHONE, as: 'gc', start: '/project/p3/links', perms: true, steps: async (s) => {
    await s.wait(1.0)
    const section = s.page.locator('[data-links="client"]')
    await s.scrollTo(section, 'client-section')
    await s.wait(0.6)
    await s.tap(section.locator('> button').first(), 'create')
    const form = s.page.locator('[data-sheet="create-client-link"]')
    await form.locator('input').first().waitFor()
    await s.wait(0.5)
    await form.locator('input').first().pressSequentially(COPY.client, { delay: 70 })
    await s.wait(0.5)
    await s.tap(form.locator('button[type="submit"]'), 'submit')
    const created = s.page.locator('[data-sheet="created-client-link"]')
    await created.waitFor()
    await s.mark('created')
    await s.wait(1.4)
    await s.tap(created.getByRole('button', { name: L.links.copy }), 'copy')
    await s.mark('copied')
    await s.wait(2.0)
  } },
  // promo 3 and 4: the client's own link on a phone
  'client-m': { device: PHONE, as: null, start: `/c#t=${CLIENT_TOKEN}`, steps: async (s) => {
    await s.wait(2.5)
    await s.smoothScroll(420, 2.2)
    await s.wait(2.5)
  } },
}

// promo 4: the owner's morning, one take per device
const day = (device) => ({ device, as: 'gc', start: '/dashboard', perms: true, steps: async (s) => {
  const mobile = device === PHONE
  await s.mark('list')
  await s.wait(3.5)
  await s.tap(row(s.page, /Tartu/), 'tartu'); await s.settle(); await s.mark('tartu'); await s.wait(3.0)
  await s.back(); await s.mark('list2'); await s.wait(0.8)
  await s.tap(row(s.page, /Elva/).last(), 'elva'); await s.settle(); await s.mark('elva'); await s.wait(1.5)
  await s.scrollTo(s.page.getByText(/Plumbing pipes|Torud pole/).first(), 'issue')
  await s.wait(1.0)
  await s.tap(s.page.getByText(/Plumbing pipes|Torud pole/).filter({ visible: true }).first(), 'issue-open'); await s.settle(); await s.mark('issue'); await s.wait(3.0)
  await s.goto('/project/p3'); await s.mark('voru'); await s.wait(1.5)
  await s.tap(s.page.locator('a, button').filter({ hasText: new RegExp('^' + L.overview.reviewReports.split(' (')[0]), visible: true }).first(), 'review'); await s.settle(); await s.mark('review'); await s.wait(2.0)
  await s.tap(s.page.getByRole('button', { name: /^(Confirm|Kinnita)$/ }).first(), 'confirm'); await s.settle(); await s.mark('confirmed'); await s.wait(2.5)
  await s.goto('/project/p3/links'); await s.mark('links'); await s.wait(mobile ? 1.0 : 3.0)
  if (mobile) await s.smoothScroll(300, 1.5)
  await s.wait(1.5)
} })
SCENARIOS['day-d'] = day(DESK)
SCENARIOS['day-m'] = day(PHONE)

// ---- recorder -------------------------------------------------------------------
mkdirSync(out, { recursive: true })
// headed: in headless mode the overview's WebGL house stalls the screencast
const browser = await chromium.launch({ executablePath: CHROME, headless: process.env.HEADLESS === '1', args: ['--window-position=-2400,0', ...(base.includes('vercel.app') ? [`--host-resolver-rules=MAP ${new URL(base).hostname} 127.0.0.1:${process.env.PROXY_PORT ?? 4443}`] : [])] })
const photos = { roof: join(out, 'roof-photo.jpg'), frame: join(out, 'frame-photo.jpg') }
{
  const ctx = await browser.newContext()
  for (const [svg, file] of [[ROOF_PHOTO, photos.roof], [FRAME_PHOTO, photos.frame]]) {
    const p = await ctx.newPage(); await p.setViewportSize({ width: 600, height: 450 })
    await p.setContent(`<body style="margin:0">${svg.replace('width="1200" height="900"', 'width="600" height="450"')}</body>`)
    await p.screenshot({ path: file, type: 'jpeg', quality: 92 }); await p.close()
  }
  await ctx.close()
}

for (const name of list.split(',')) {
  const sc = SCENARIOS[name]
  if (!sc) throw new Error(`unknown scenario ${name}`)
  const ctx = await browser.newContext({ ...sc.device, locale: lang === 'et' ? 'et-EE' : 'en-GB', timezoneId: 'Europe/Tallinn', colorScheme: 'light', ignoreHTTPSErrors: true, reducedMotion: process.env.MOTION === '1' ? 'no-preference' : 'reduce' })
  if (sc.perms) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  await installFixtures(ctx, { as: sc.as, locale: lang })
  if (!sc.as) await ctx.addInitScript((l) => { try { localStorage.setItem('buildproof.locale', l) } catch {} }, lang)
  await mocks(ctx, photos)
  const page = await ctx.newPage()
  const url = (p) => `${base}${p}`
  // warm the font cache (font-display: optional), as on a device that opened the app before
  await page.goto(url(sc.start)); await page.waitForLoadState('networkidle'); await page.evaluate(() => document.fonts.ready)

  const cdp = await ctx.newCDPSession(page)
  const frames = []
  // Frames by repeated Page.captureScreenshot: the screencast stalls on the overview's WebGL
  // house. Each frame is stamped at the middle of its capture.
  let recording = false
  const grab = async () => {
    while (recording) {
      const a = Date.now() / 1000
      try {
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true })
        frames.push({ ts: (a + Date.now() / 1000) / 2, buf: Buffer.from(data, 'base64') })
      } catch { await new Promise((ok) => setTimeout(ok, 30)) }
    }
  }
  let grabber
  const W = sc.device.viewport.width * sc.device.deviceScaleFactor, H = sc.device.viewport.height * sc.device.deviceScaleFactor
  await page.goto(url(sc.start)); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600)
  recording = true
  grabber = grab()
  await page.waitForTimeout(150)
  // a static page sends no frames: nudge one so the take starts on a picture
  await page.evaluate(() => { document.body.style.outline = '0 solid transparent'; requestAnimationFrame(() => { document.body.style.outline = '' }) })
  const t0 = Date.now() / 1000
  const ev = { taps: [], marks: {} }
  const clock = () => +(Date.now() / 1000 - t0).toFixed(3)
  const s = {
    page,
    wait: (sec) => page.waitForTimeout(Math.round(sec * 1000)),
    settle: async () => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(350) },
    mark: async (m) => { ev.marks[m] = clock() },
    goto: async (p) => { await page.goto(url(p)); await page.waitForLoadState('networkidle'); await page.waitForTimeout(300) },
    back: async () => { await page.goBack(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(300) },
    tap: async (loc, label) => {
      await loc.scrollIntoViewIfNeeded()
      const b = await loc.boundingBox()
      ev.taps.push({ label, t: clock(), x: +(b.x + b.width / 2).toFixed(1), y: +(b.y + b.height / 2).toFixed(1) })
      if (sc.device.hasTouch) await loc.tap(); else { await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await loc.click() }
    },
    smoothScroll: async (dy, sec) => {
      const steps = Math.round(sec * 30)
      for (let i = 1; i <= steps; i++) {
        const e = 0.5 - Math.cos((Math.PI * i) / steps) / 2, prev = 0.5 - Math.cos((Math.PI * (i - 1)) / steps) / 2
        await page.evaluate((d) => window.scrollBy(0, d), dy * (e - prev))
        await page.waitForTimeout(1000 / 30)
      }
    },
    scrollTo: async (loc, label) => {
      const b = await loc.boundingBox()
      const target = Math.max(0, b.y - sc.device.viewport.height * 0.3)
      ev.marks[`scroll-${label}`] = clock()
      await s.smoothScroll(target, 0.9)
    },
  }
  await sc.steps(s)
  recording = false
  await grabber
  ev.end = clock()
  await ctx.close()

  const fdir = join(out, `frames-${name}-${lang}`)
  rmSync(fdir, { recursive: true, force: true }); mkdirSync(fdir)
  const kept = frames.filter((f) => f.ts >= t0 - 1)
  let txt = ''
  kept.forEach((f, i) => {
    const file = `f${String(i).padStart(5, '0')}.jpg`
    writeFileSync(join(fdir, file), f.buf)
    const start = Math.max(f.ts, t0), next = Math.min(kept[i + 1]?.ts ?? t0 + ev.end, t0 + ev.end)
    if (next > start) txt += `file '${file}'\nduration ${(next - start).toFixed(4)}\n`
  })
  txt += `file 'f${String(kept.length - 1).padStart(5, '0')}.jpg'\n`
  writeFileSync(join(fdir, 'list.txt'), txt)
  const mp4 = join(out, `${name}-${lang}.mp4`)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(fdir, 'list.txt'),
    '-vf', `fps=30,scale=${W}:${H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-movflags', '+faststart', mp4])
  const res = { scenario: name, lang, viewport: sc.device.viewport, scale: sc.device.deviceScaleFactor, ...ev, frames: kept.length, ts: frames.map((f) => +(f.ts - t0).toFixed(2)) }
  writeFileSync(join(out, `${name}-${lang}.json`), JSON.stringify(res, null, 2))
  console.log(JSON.stringify({ name, end: ev.end, marks: ev.marks, taps: ev.taps.map((t) => `${t.label}@${t.t}`) }))
}
await browser.close()
