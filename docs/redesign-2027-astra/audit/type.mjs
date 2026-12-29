// Run from the repository root with the concept preview on 5194.
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { findChrome } from '../../../scripts/lib/fixtures.mjs'
import { setupBefore } from './capture.mjs'

const browser = await chromium.launch({ executablePath: await findChrome() })
try {
  const ctx = await browser.newContext({ viewport: { width: 1178, height: 900 }, deviceScaleFactor: 1 })
  const path = await setupBefore(ctx, 'login', 'et', 'light')
  const page = await ctx.newPage()
  await page.goto('http://127.0.0.1:5194' + path, { waitUntil: 'networkidle' })
  const metrics = await page.evaluate(async () => {
    const lines = [
      ['et', 'Võru · Jüri 8 · ÕÄÖÜ ŠŽ', 24, 500],
      ['ru', 'Выру · Юри 8 · ЙЁЩЬ', 24, 500],
      ['et', 'Kontrolli töötajate aruandeid', 17, 500],
      ['ru', 'Проверить отчёты рабочих', 17, 500],
      ['et', 'Elekter — kilp, korruste juhtmestik ja maanduse kontroll', 17, 400],
      ['ru', 'Электрика — щит, разводка по этажам и проверка заземления', 17, 400],
      ['et', '29 € + km  ·  25 → 60%  ·  01.02.2027', 17, 400],
    ]
    const test = document.createElement('main')
    test.style.cssText = 'background:#ced4d8;display:flex;gap:4px;width:1178px;color:#152636;'
    document.body.replaceChildren(test)
    const widths = []
    for (const font of ['Fira Sans', 'system-ui', 'Onest']) {
      const col = document.createElement('section')
      col.style.cssText = 'width:390px;padding:31px;box-sizing:border-box;background:#fff'
      test.append(col)
      for (const [lang, text, size, weight] of [['en', font, 30, 500], ...lines]) {
        const row = document.createElement('div')
        row.style.cssText = 'padding:14px 0;border-bottom:1px solid #ced4d8;font:' + weight + ' ' + size + 'px/1.4 ' + font
        row.textContent = text
        row.lang = lang
        col.append(row)
        await document.fonts.load(getComputedStyle(row).font, text)
        const clone = row.cloneNode(true)
        clone.style.width = 'max-content'
        col.append(clone)
        widths.push([font, text, Math.round(clone.getBoundingClientRect().width), Math.round((row.offsetHeight - 29) / (size * 1.4))])
        clone.remove()
      }
    }
    return widths
  })
  console.table(metrics)
  await sharp(await page.locator('main').screenshot()).webp({ lossless: true })
    .toFile(fileURLToPath(new URL('type.webp', import.meta.url)))
} finally { await browser.close() }
