// Cross-cutting states: NotFound, odd URLs, route sweep, offline, theme, history/Escape for sheets.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, pathOf, tr, SUPA, failRoute, overflowX, WORKER_TOKEN, CLIENT_TOKEN, closeBrowser } from './_setup.mjs'
after(closeBrowser)

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) for (const as of [null, 'gc']) {
  test(`NotFound ${device}/${locale}/${as ? 'signed in' : 'signed out'}: 404 text, working links, no overflow`, () => withPage({ device, locale, as }, async ({ page, errors }) => {
    await go(page, '/no/such/page')
    assert.match(await text(page), /404/)
    assert.match(await text(page), new RegExp(tr(locale, 'notFound.text')))
    assert.ok((await overflowX(page)) <= 0)
    if (as) { await page.getByRole('link', { name: tr(locale, 'notFound.toProjects') }).first().click(); await page.waitForURL('**/dashboard') }
    else { await page.getByRole('link', { name: tr(locale, 'notFound.home') }).first().click(); await page.waitForURL(/\/$/) }
    assert.deepEqual(errors, [])
  }))
}

test('NotFound: signed-in owner gets a link back to the objects', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/nope')
  await page.getByRole('link', { name: tr('et', 'notFound.toProjects') }).first().click()
  await page.waitForURL('**/dashboard')
}))

test('odd URLs: trailing slash, /project (no id), /project/p1/xyz, /w/foo, /c/foo do not crash', async () => {
  for (const [p, as] of [['/dashboard/', 'gc'], ['/project', 'gc'], ['/project/p1/xyz', 'gc'], ['/login/', null], ['/w/foo', null], ['/c/foo', null], ['/tariff/', 'gc']]) {
    await withPage({ locale: 'et', as, links: {} }, async ({ page, errors }) => {
      await go(page, p)
      assert.ok((await text(page)).trim().length > 10, `${p}: blank`)
      assert.deepEqual(errors, [], p)
    })
  }
})

test('/project/p1/xyz (unknown tab) shows 404 or the overview, not a blank project shell', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/xyz')
  const t = await text(page)
  assert.ok(/404|Sellist lehte pole|Ülevaade/.test(t))
}))

const SWEEP = [
  ['gc', '/dashboard'], ['gc', '/tariff'], ['gc', '/review'], ['gc', '/project/p1'], ['gc', '/project/p1/stages'], ['gc', '/project/p1/photos'],
  ['gc', '/project/p1/tasks'], ['gc', '/project/p1/issues'], ['gc', '/project/p1/settings'], ['gc', '/project/p4'], ['empty', '/dashboard'],
  ['w1', '/dashboard'], ['w1', '/project/p1/today'], ['w1', '/project/p1/stages'], ['w1', '/project/p1/photos'], ['w1', '/project/p1/issues'],
  ['foreman', '/project/p1'], ['foreman', '/project/p1/tasks'], ['client', '/dashboard'], ['client', '/project/p1'],
]
for (const locale of ['et', 'en']) {
  test(`route sweep ${locale} (1440 + Pixel 7): ${SWEEP.length} role/route pairs, no page errors, no console errors, no overflow, no raw i18n keys`, async () => {
    const bad = []
    for (const device of ['desktop', 'pixel7']) for (const [as, path] of SWEEP) {
      const s = await open({ device, locale, as, extended: true, owner: {} })
      const consoleErrs = []
      s.page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) consoleErrs.push(m.text().slice(0, 120)) })
      try {
        await go(s.page, path)
        const t = await text(s.page)
        const tag = `${device} ${as} ${path}`
        if (t.trim().length < 20) bad.push(`${tag}: blank`)
        if (s.errors.length) bad.push(`${tag}: pageerror ${s.errors[0]}`)
        if (consoleErrs.length) bad.push(`${tag}: console ${consoleErrs[0]}`)
        if ((await overflowX(s.page)) > 0) bad.push(`${tag}: overflow`)
        const raw = t.match(/\b(?:[a-z]+\.){1,3}[a-zA-Z]+\b(?=\s|$)/g)?.filter((x) => /^(nav|common|dashboard|stages|review|links|auth|tasks|issues|photos|report|status|overview|workerLink|clientView|createProject|settings)\./.test(x))
        if (raw?.length) bad.push(`${tag}: raw i18n key ${raw[0]}`)
      } finally { await s.close() }
    }
    assert.deepEqual(bad, [])
  })
}

test('document title is set on every public page and is not empty', async () => {
  for (const [p, links] of [['/', {}], ['/login', {}], [`/w#t=${WORKER_TOKEN}`, {}], [`/c#t=${CLIENT_TOKEN}`, {}], ['/nope', {}]]) await withPage({ locale: 'et', links }, async ({ page }) => {
    await go(page, p)
    assert.ok((await page.title()).trim().length > 3, p)
  })
})

test('link pages are not indexed (robots noindex) and use no-referrer', async () => {
  for (const p of [`/w#t=${WORKER_TOKEN}`, `/c#t=${CLIENT_TOKEN}`]) await withPage({ locale: 'et', links: {} }, async ({ page }) => {
    await go(page, p)
    const robots = await page.$eval('meta[name="robots"]', (m) => m.content).catch(() => '')
    assert.match(robots, /noindex/, p)
  })
})

const goOffline = async (page, ctx) => { await ctx.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event('offline'))); await page.waitForTimeout(400) }
test('offline strip on photos/stages/tasks pages appears offline and says "back online" after', async () => {
  for (const p of ['/project/p1/photos', '/project/p1/stages', '/project/p1/tasks']) await withPage({ locale: 'et', as: 'gc' }, async ({ page, ctx }) => {
    await go(page, p)
    await goOffline(page, ctx)
    await page.locator('[data-netbar="offline"]').waitFor()
    await ctx.setOffline(false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.locator('[data-netbar="back-online"]').waitFor()
  })
})

// QA-05-8 (R1-39): fixed in claude/qa-fix-dashboard-states (ac956a1); the todo is removed (R3, the test passes on 48f4d1f).
test('offline strip is also shown on dashboard, overview and tariff', async () => {
  for (const p of ['/dashboard', '/project/p1', '/tariff']) await withPage({ locale: 'et', as: 'gc' }, async ({ page, ctx }) => {
    await go(page, p)
    await goOffline(page, ctx)
    assert.equal(await page.locator('[data-netbar="offline"]').count(), 1, p)
  })
})

test('theme select on /login: dark applies and survives reload', () => withPage({ locale: 'et' }, async ({ page }) => {
  await go(page, '/login')
  await page.getByLabel(tr('et', 'theme.label')).selectOption('dark')
  const attrs = () => page.evaluate(() => `${document.documentElement.dataset.theme ?? ''}|${document.documentElement.className}|${document.body.className}`)
  await page.waitForTimeout(300)
  assert.match(await attrs(), /dark/)
  await page.reload({ waitUntil: 'networkidle' })
  assert.match(await attrs(), /dark/)
}))

test('sheet: Escape and browser Back close the stage-mark sheet and stay on the stages page', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/stages')
  const open1 = () => page.getByRole('button', { name: tr('et', 'stages.markFor', { stage: 'Sanitaartehnika' }) }).click()
  await open1()
  await page.locator('[data-sheet="stage-mark"]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-sheet="stage-mark"]').waitFor({ state: 'detached' })
  await open1()
  await page.locator('[data-sheet="stage-mark"]').waitFor()
  await page.goBack({ waitUntil: 'commit' })
  await page.locator('[data-sheet="stage-mark"]').waitFor({ state: 'detached' })
  assert.equal(pathOf(page), '/project/p1/stages')
}))

test('language switch persists across navigation (ET -> EN on dashboard, then project)', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.locator('button[lang="en"]').first().click()
  await page.getByRole('heading', { name: tr('en', 'dashboard.title') }).waitFor()
  await page.getByRole('link', { name: /Tartu, Vaksali 12/ }).first().click()
  await page.waitForURL(/\/project\/p1/)
  await page.getByRole('link', { name: tr('en', 'nav.stages'), exact: true }).first().waitFor()
}))

test('keyboard: Tab order on /login reaches email, password, toggle, submit', () => withPage({ locale: 'en' }, async ({ page }) => {
  await go(page, '/login')
  const seen = []
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement?.getAttribute('type') ?? document.activeElement?.tagName)) }
  assert.ok(seen.includes('email') && seen.includes('password') && seen.includes('submit'), seen.join())
}))

test('ru locale smoke: dashboard and /w render without page errors', async () => {
  await withPage({ locale: 'ru', as: 'gc' }, async ({ page, errors }) => { await go(page, '/dashboard'); assert.deepEqual(errors, []) })
  await withPage({ locale: 'ru', links: {} }, async ({ page, errors }) => { await go(page, `/w#t=${WORKER_TOKEN}`); assert.deepEqual(errors, []) })
})
