// Records the real worker path on /w#t=… of a local fixture build, on a phone
// viewport 390×844 at ×2, and measures taps and time from opening the link to
// «Sent ✓».
//
//   node capture/worker-path.mjs <base-url> <en|et> <out-dir> [chrome-path]
//
// The app runs unchanged; only /api/worker-link-* is answered from the fixtures
// below (same shape as scripts/lib/fixtures-links-public.mjs, in the ad's
// language). The pauses between taps stand in for a person reading the screen
// and pressing the button: they are part of the measured time, see README.
//
// Writes <out-dir>/worker-<lang>.mp4 (780×1688, 30 fps) and worker-<lang>.json
// (tap times and centres in recording seconds, the measured total).
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FRAME_PHOTO, ROOF_PHOTO } from './photos.mjs'

const [base = 'http://localhost:4340', lang = 'en', outArg = 'rec', chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'] = process.argv.slice(2)
const out = resolve(outArg)
const repo = fileURLToPath(new URL('../../../', import.meta.url))
const L = JSON.parse(readFileSync(join(repo, `src/i18n/locales/${lang}.json`), 'utf8'))
const COPY = {
  en: { project: 'Võru, Jüri 8 · roof renovation', worker: 'Mart Sepp' },
  et: { project: 'Võru, Jüri 8 · katuse remont', worker: 'Mart Sepp' },
}[lang]

// Human pacing (seconds after the previous step has settled on screen).
const PAUSE = { firstLook: 1.3, toPhoto: 1.0, camera: 1.8, toPercent: 1.0, toSend: 0.9, tail: 1.6 }

const TOKEN = 'fixtureWorkerToken_0123456789abcdefghijklmnop'
const H = 3600e3, D = 24 * H
const t0Data = Date.parse('2026-12-17T08:00:00Z')
const iso = (ms) => new Date(ms).toISOString()
const STAGES = {
  project_id: 'p-voru', project_name: COPY.project, worker_name: COPY.worker,
  stages: [
    { id: '00000000-0000-4000-8000-0000000000b1', name: 'Фундамент', progress_percent: 100 },
    { id: '00000000-0000-4000-8000-0000000000b2', name: 'Каркас', progress_percent: 100 },
    { id: '00000000-0000-4000-8000-0000000000b3', name: 'Кровля', progress_percent: 60 },
    { id: '00000000-0000-4000-8000-0000000000b4', name: 'Окна', progress_percent: 0 },
  ],
}
const report = (id, stage, pct, status, ago, photo) => ({
  id, stage_id: STAGES.stages[stage].id, claimed_percent: pct, status,
  created_at: iso(t0Data - ago), taken_at: iso(t0Data - ago - 5 * 60e3), device_time: iso(t0Data - ago), uploaded_at: iso(t0Data - ago),
  photos: [{ path: `p-voru/${id}.jpg`, url: `/fixture-photos/${photo}.jpg` }],
})
const REPORTS = [report('r1', 2, 60, 'confirmed', 26 * H, 'roof'), report('r2', 1, 100, 'confirmed', 6 * D, 'frame')]

const browser = await chromium.launch({ executablePath: chrome })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  locale: lang === 'et' ? 'et-EE' : 'en-GB', timezoneId: 'Europe/Tallinn',
})
await ctx.addInitScript((l) => localStorage.setItem('buildproof.locale', l), lang)

// The two «photos»: rendered once to JPEG, served for the old reports and picked by the camera.
mkdirSync(out, { recursive: true })
const shoot = async (svg, file) => {
  const p = await ctx.newPage()
  await p.setViewportSize({ width: 600, height: 450 })
  await p.setContent(`<body style="margin:0">${svg.replace('width="1200" height="900"', 'width="600" height="450"')}</body>`)
  await p.screenshot({ path: file, type: 'jpeg', quality: 92 })
  await p.close()
}
const roofJpg = join(out, 'roof-photo.jpg'), frameJpg = join(out, 'frame-photo.jpg')
await shoot(ROOF_PHOTO, roofJpg)
await shoot(FRAME_PHOTO, frameJpg)

const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const authed = (route) => (route.request().headers().authorization ?? '') === `Bearer ${TOKEN}`
await ctx.route('**/fixture-photos/**', (route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: readFileSync(route.request().url().includes('frame') ? frameJpg : roofJpg) }))
await ctx.route('**/api/worker-link-stages', (r) => authed(r) ? json(r, 200, STAGES) : json(r, 401, { error: 'invalid_worker_link' }))
await ctx.route('**/api/worker-link-reports**', (r) => authed(r) ? json(r, 200, { reports: REPORTS }) : json(r, 401, { error: 'invalid_worker_link' }))
await ctx.route('**/api/worker-link-submit', (r) => {
  let body = {}
  try { body = JSON.parse(r.request().postData() ?? '{}') } catch { /* keep {} */ }
  // Like the server: the new report is listed first, accepted (a +10 step is below the review threshold).
  const id = body.client_request_id ?? 'r-new'
  if (!REPORTS.some((x) => x.id === id)) REPORTS.unshift({ ...report(id, 2, body.new_percent ?? body.claimed_percent ?? 70, 'accepted', 0, 'roof'), created_at: new Date().toISOString(), uploaded_at: new Date().toISOString() })
  return json(r, 200, { report_id: id, status: 'accepted', duplicate_of: null, duplicate_request: false })
})

const url = `${base}/w#t=${TOKEN}`
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
// Fonts use font-display: optional: one visit first so they are cached, as on a phone that opened the page before.
await page.goto(url)
await page.waitForLoadState('networkidle')
await page.evaluate(() => document.fonts.ready)
await page.goto('about:blank')

// ---- recording ----
const cdp = await ctx.newCDPSession(page)
const frames = []
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  frames.push({ ts: metadata.timestamp, buf: Buffer.from(data, 'base64') })
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1, maxWidth: 780, maxHeight: 1688 })
await page.waitForTimeout(300)

const events = { taps: [], lang }
const clock = () => Date.now() / 1000
const wait = (s) => page.waitForTimeout(Math.round(s * 1000))
const tap = async (locator, label) => {
  await locator.scrollIntoViewIfNeeded()
  const b = await locator.boundingBox()
  events.taps.push({ label, t: clock(), x: b.x + b.width / 2, y: b.y + b.height / 2 })
  await locator.tap()
}

const tOpen = clock()
await page.goto(url)
const roofRow = page.locator('[data-link-stages] button', { hasText: L.stageTemplates.roof }).first()
await roofRow.waitFor()
events.loaded = clock()
await wait(PAUSE.firstLook)
await tap(roofRow, 'stage')
const takePhoto = page.getByRole('button', { name: L.workerLink.takePhoto, exact: true })
await takePhoto.waitFor()
await wait(PAUSE.toPhoto)
const chooser = page.waitForEvent('filechooser')
await tap(takePhoto, 'photo')
const fc = await chooser
await wait(PAUSE.camera) // the phone's own camera app: shutter and «use photo», not BuildProof
events.shutter = clock()
await fc.setFiles(roofJpg)
const plus = page.getByRole('button', { name: L.report.plus10, exact: true })
await plus.waitFor()
await wait(PAUSE.toPercent)
await tap(plus, 'percent')
await wait(PAUSE.toSend)
await tap(page.getByRole('button', { name: L.report.send, exact: true }), 'send')
await page.getByText(L.workerLink.state.sent).waitFor()
events.sent = clock()
await wait(PAUSE.tail)
await cdp.send('Page.stopScreencast')
await browser.close()

// ---- assemble a 30 fps video from the screencast frames ----
const rel = (t) => +(t - tOpen).toFixed(3)
const fdir = join(out, `frames-${lang}`)
rmSync(fdir, { recursive: true, force: true })
mkdirSync(fdir)
const kept = frames.filter((f) => f.ts >= tOpen - 0.2)
let list = ''
kept.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`
  writeFileSync(join(fdir, name), f.buf)
  const next = kept[i + 1]?.ts ?? f.ts + 0.5
  list += `file '${name}'\nduration ${Math.max(0.001, next - Math.max(f.ts, tOpen)).toFixed(4)}\n`
})
list += `file 'f${String(kept.length - 1).padStart(5, '0')}.jpg'\n`
writeFileSync(join(fdir, 'list.txt'), list)
const mp4 = join(out, `worker-${lang}.mp4`)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(fdir, 'list.txt'),
  '-vf', 'fps=30,scale=780:1688:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '12', '-preset', 'slow', '-movflags', '+faststart', mp4])

const result = {
  lang, url: '/w#t=…', viewport: '390×844 @2x',
  firstFrameOffset: kept.length ? rel(kept[0].ts) : null,
  loaded: rel(events.loaded), shutter: rel(events.shutter), sent: rel(events.sent),
  taps: events.taps.map((t) => ({ label: t.label, t: rel(t.t), x: +t.x.toFixed(1), y: +t.y.toFixed(1) })),
  appTaps: events.taps.length, cameraStep: 'phone camera (outside BuildProof): shutter + accept, simulated as a pause of ' + PAUSE.camera + ' s',
  pauses: PAUSE, frames: kept.length, errors,
}
writeFileSync(join(out, `worker-${lang}.json`), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
