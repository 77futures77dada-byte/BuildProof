// Landing font performance: LCP, CLS, bytes before LCP and font requests,
// on a throttled phone (Lighthouse "Slow 4G": 150 ms RTT, 1.6 Mbps down,
// 750 kbps up, CPU ×4), cold cache, median of N runs per locale and viewport.
//
//   ALLOW_PLACEHOLDERS=1 npm run build && npx vite preview --port 4340
//   node docs/landing/fonts-perf.mjs http://localhost:4340 [runs] [chrome-path]
//
// Needs `playwright-core` (run from a scratch folder) and a local Chrome.
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:4340'
const runs = Number(process.argv[3] ?? 5)
const chrome = process.argv[4] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const browser = await chromium.launch({ executablePath: chrome })

async function once({ locale, width, height }) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: locale === 'ru' ? 'ru-RU' : locale === 'et' ? 'et-EE' : 'en-US', deviceScaleFactor: 2 })
  await ctx.addInitScript((l) => {
    try { localStorage.setItem('buildproof.locale', l) } catch {}
    window.__lcp = 0
    window.__cls = 0
    new PerformanceObserver((list) => { for (const e of list.getEntries()) { window.__lcp = e.startTime; window.__lcpEl = (e.element?.tagName ?? '?') + '.' + (e.element?.className ?? '') } }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })
  }, locale)
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

  const t0 = Date.now()
  const reqs = new Map()
  cdp.on('Network.responseReceived', (e) => reqs.set(e.requestId, { url: e.response.url, t: Date.now() - t0 }))
  const done = []
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) done.push({ ...r, bytes: e.encodedDataLength, end: Date.now() - t0 }) })

  await page.goto(`${base}/`, { waitUntil: 'load' })
  await page.waitForTimeout(2500) // let late fonts arrive and swap
  const { lcp, cls, lcpEl } = await page.evaluate(() => ({ lcp: window.__lcp, cls: window.__cls, lcpEl: window.__lcpEl }))
  const fonts = done.filter((r) => r.url.includes('/fonts/'))
  const beforeLcp = done.filter((r) => r.end <= lcp + 50).reduce((s, r) => s + r.bytes, 0)
  await ctx.close()
  return {
    lcp: Math.round(lcp),
    lcpEl,
    cls: Number(cls.toFixed(3)),
    kbBeforeLcp: Math.round(beforeLcp / 1024),
    kbTotal: Math.round(done.reduce((s, r) => s + r.bytes, 0) / 1024),
    fontKb: Math.round(fonts.reduce((s, r) => s + r.bytes, 0) / 1024),
    fonts: fonts.map((f) => f.url.split('/fonts/')[1]).sort().join(' '),
  }
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
for (const locale of ['ru', 'et']) {
  for (const [label, width, height] of [['390', 390, 844], ['1440', 1440, 900]]) {
    const rs = []
    for (let i = 0; i < runs; i++) rs.push(await once({ locale, width, height }))
    console.log(
      `${locale} ${label}: LCP ${median(rs.map((r) => r.lcp))} ms · CLS ${median(rs.map((r) => r.cls))} · ` +
        `${median(rs.map((r) => r.kbBeforeLcp))} KB before LCP · ${median(rs.map((r) => r.kbTotal))} KB total · ` +
        `fonts ${median(rs.map((r) => r.fontKb))} KB · LCP el ${rs[0].lcpEl}`,
    )
  }
}
await browser.close()
