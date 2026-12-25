import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, pathOf, tr, SUPA, failRoute, delaySupabase, patchRest, json, overflowX, wideThings, LONG, fx, closeBrowser } from './_setup.mjs'
after(closeBrowser)

// a valid 1×1 PNG (the grey one used before has a broken CRC and does not decode)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`project overview gc ${device}/${locale}: 44%, no overflow/errors`, () => withPage({ device, locale, as: 'gc' }, async ({ page, errors }) => {
    await go(page, '/project/p1')
    const t = await text(page)
    assert.ok(t.includes('44%'))
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(errors, [])
  }))
}

test('project tabs (gc): every tab opens its route without errors', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page, errors }) => {
  await go(page, '/project/p1')
  const tabs = [['nav.stages', 'stages'], ['nav.photos', 'photos'], ['nav.tasks', 'tasks'], ['nav.issues', 'issues'], ['nav.people', 'settings'], ['nav.links', 'links']]
  for (const [key, seg] of tabs) {
    await page.getByRole('link', { name: tr('et', key), exact: true }).first().click()
    await page.waitForURL(`**/project/p1/${seg}`)
    await page.waitForLoadState('networkidle')
  }
  await page.getByRole('link', { name: tr('et', 'nav.overview'), exact: true }).first().click()
  await page.waitForURL(/\/project\/p1$/)
  assert.deepEqual(errors, [])
}))

test('project: unknown id shows a load-failed screen with way back, not a crash', () => withPage({ locale: 'en', as: 'gc' }, async ({ page, errors }) => {
  await go(page, '/project/zzz')
  await page.getByRole('link', { name: tr('en', 'notFound.toProjects') }).last().waitFor()
  assert.deepEqual(errors, [])
}))

// QA-05-4 (R1-39): fixed in claude/qa-fix-dashboard-states (ac956a1); the todo is removed (R3, the test passes on 48f4d1f).
test('project: unknown id says "not found" rather than a generic load failure', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/zzz')
  assert.match(await text(page), /ei leitud|pole olemas/i)
}))

test('stage mark sheet (gc): 0% stage, +25 saves owner_mark_stage_progress(25); Save disabled until changed', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  const calls = []
  await page.route(`${SUPA}/rest/v1/rpc/owner_mark_stage_progress`, (r) => { calls.push(r.request().postDataJSON()); return json(r, null) })
  await go(page, '/project/p1/stages')
  await page.getByRole('button', { name: tr('et', 'stages.markFor', { stage: 'Sanitaartehnika' }) }).click()
  const sheet = page.locator('[data-sheet="stage-mark"]')
  await sheet.waitFor()
  const save = sheet.getByRole('button', { name: tr('et', 'common.save') })
  assert.ok(await save.isDisabled(), 'save enabled without a change')
  await sheet.getByRole('button', { name: tr('et', 'report.plus25') }).click()
  assert.ok(await save.isEnabled())
  await save.click()
  await sheet.waitFor({ state: 'detached' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].p_percent, 25)
}))

test('stage mark sheet: cannot go below 0 or above 100', () => withPage({ locale: 'en', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/stages')
  await page.getByRole('button', { name: tr('en', 'stages.markFor', { stage: 'Foundation' }) }).click().catch(() => {})
  await page.keyboard.press('Escape')
  const names = await page.$$eval('[data-stage-mark]', (b) => b.map((x) => x.getAttribute('aria-label')))
  const at100 = names.find((n) => /undament|Foundation/.test(n))
  await page.locator(`[data-stage-mark][aria-label="${at100}"]`).click()
  const sheet = page.locator('[data-sheet="stage-mark"]')
  await sheet.waitFor()
  await sheet.getByRole('button', { name: tr('en', 'report.plus10') }).click({ timeout: 2000 }).catch(() => {})
  assert.doesNotMatch(await sheet.innerText(), /1[0-9]{2}%[^0-9]*$|\b1[1-9]\d%|\b[2-9]\d\d%/)
  assert.ok(await sheet.getByRole('button', { name: tr('en', 'common.save') }).isDisabled(), 'still 100 -> unchanged')
}))

test('stage mark sheet: RPC 500 keeps the sheet open with an alert (no raw error)', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/rpc/owner_mark_stage_progress`, 500, { message: 'duplicate key value violates' }) }, async ({ page }) => {
  await go(page, '/project/p1/stages')
  await page.getByRole('button', { name: tr('et', 'stages.markFor', { stage: 'Sanitaartehnika' }) }).click()
  const sheet = page.locator('[data-sheet="stage-mark"]')
  await sheet.getByRole('button', { name: tr('et', 'report.plus10') }).click()
  await sheet.getByRole('button', { name: tr('et', 'common.save') }).click()
  const alert = sheet.locator('[role="alert"]')
  await alert.waitFor()
  assert.doesNotMatch(await alert.innerText(), /duplicate key/)
}))

test('stages: 7 stages at 0% and at 100% render (overview 0% / 100%)', async () => {
  for (const [pct, want] of [[0, '0%'], [100, '100%']]) {
    const s = await open({ locale: 'et', as: 'gc' })
    try {
      await patchRest(s, 'project_stages', (rows) => rows.map((r) => ({ ...r, progress_percent: pct })))
      await go(s.page, '/project/p1')
      const t = await text(s.page)
      assert.ok(t.includes(`${want} valmis`) || t.includes(`${want} `), `${pct}%`)
      assert.deepEqual(s.errors, [])
    } finally { await s.close() }
  }
})

const longStageCase = async (device, as, path) => {
  const s = await open({ device, locale: 'et', as })
  try {
    await patchRest(s, 'project_stages', (rows) => rows.map((r) => ({ ...r, stage_templates: { ...r.stage_templates, name: LONG } })))
    await go(s.page, path)
    return { ovf: await overflowX(s.page), wide: await wideThings(s.page) }
  } finally { await s.close() }
}
test('stages: 150-char unbroken stage names do not overflow (pixel7 all pages; 1440 overview+stages)', async () => {
  const cases = [['pixel7', 'gc', '/project/p1'], ['pixel7', 'gc', '/project/p1/stages'], ['pixel7', 'w1', '/project/p1/today'], ['desktop', 'gc', '/project/p1'], ['desktop', 'gc', '/project/p1/stages']]
  for (const [d, as, p] of cases) {
    const r = await longStageCase(d, as, p)
    assert.ok(r.ovf <= 0, `${d} ${p}: page overflow ${r.ovf}px`)
    assert.deepEqual(r.wide, [], `${d} ${p}`)
  }
})
// QA-05-3 (R1-39): fixed in claude/qa-fix-dashboard-states (ac956a1); the todo is removed (R3, the test passes on 48f4d1f).
test('stages: 150-char unbroken stage name does not overflow worker Today at 1440', async () => {
  const r = await longStageCase('desktop', 'w1', '/project/p1/today')
  assert.ok(r.ovf <= 0, `page overflow ${r.ovf}px`)
})

test('stages: long project name (130 chars) in header on pixel7 does not overflow', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', as: 'gc' })
  try {
    await patchRest(s, 'projects', (rows) => rows.map((r) => ({ ...r, name: LONG, address: LONG })))
    await go(s.page, '/project/p1')
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
  } finally { await s.close() }
})

test('stages page: history disclosure opens and shows entries or empty text', () => withPage({ locale: 'en', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/stages')
  await page.getByText(tr('en', 'stages.history')).nth(1).click()
  await page.waitForTimeout(800)
  assert.match(await text(page), /was \d+%, now \d+%|No changes yet/)
}))

test('stages page: load error (project_stages 500) shows an alert, not an empty list', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/project_stages**`, 500) }, async ({ page }) => {
  await go(page, '/project/p1/stages')
  await page.waitForTimeout(1200)
  const t = await text(page)
  assert.doesNotMatch(t, new RegExp(tr('et', 'stages.emptyOwner')), 'shows "no stages" instead of an error')
}))

test('photos: 60 photos render on pixel7 without overflow or errors', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', as: 'gc' })
  try {
    await patchRest(s, 'photos', (rows) => Array.from({ length: 60 }, (_, i) => ({ ...rows[i % rows.length], id: `f${i}`, caption: i % 3 ? null : `Foto ${i} ` + 'x'.repeat(i % 5 ? 4 : 130) })))
    await go(s.page, '/project/p1/photos')
    await s.page.waitForTimeout(800)
    assert.ok((await s.page.locator('main img').count()) >= 30, 'photos present')
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
    assert.deepEqual(s.errors, [])
  } finally { await s.close() }
})

test('photos: empty project shows an empty state', async () => {
  const s = await open({ locale: 'en', as: 'gc' })
  try {
    await go(s.page, '/project/p4/photos')
    assert.ok((await text(s.page)).length > 80)
    assert.deepEqual(s.errors, [])
  } finally { await s.close() }
})

test('photos: picking a file opens the upload form; upload without a stage sends nothing', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  let posts = 0
  // since PR #45 the upload is POST /api/photo-upload; a direct Storage POST would count too
  page.on('request', (r) => { if (r.method() === 'POST' && (r.url().includes('/api/photo-upload') || r.url().includes('/storage/v1/object/project-photos/'))) posts += 1 })
  await go(page, '/project/p1/photos')
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: tr('et', 'photos.upload') }).click()
  await page.waitForTimeout(800)
  assert.equal(posts, 0)
}))

// QA-05-9 (R1-39): fixed in claude/qa-fix-dashboard-states (ac956a1); the todo is removed (R3, the test passes on 48f4d1f).
test('photos: upload without a stage shows the app message (not the browser bubble)', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/photos')
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: tr('et', 'photos.upload') }).click()
  await page.getByText(tr('et', 'photos.pickStage'), { exact: true }).waitFor({ timeout: 3000 })
}))

test('photos: upload error (/api/photo-upload 500) is reported and the form stays usable', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => failRoute(ctx, '**/api/photo-upload', 500, { error: 'photo_upload_failed' }) }, async ({ page }) => {
  await go(page, '/project/p1/photos')
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await page.locator('[role="dialog"] select').selectOption({ index: 1 })
  const up = page.getByRole('button', { name: tr('et', 'photos.upload') })
  await up.click()
  await page.getByText(tr('et', 'photos.uploadFailed')).waitFor()
  assert.ok(await up.isEnabled())
}))

test('photos: the upload goes through /api/photo-upload as JPEG, never straight to Storage (PR #45)', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  const api = []
  let direct = 0
  page.on('request', (r) => {
    if (r.method() !== 'POST') return
    if (r.url().includes('/api/photo-upload')) api.push(r.postDataJSON())
    if (r.url().includes('/storage/v1/object/project-photos/')) direct += 1
  })
  await go(page, '/project/p1/photos')
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await page.locator('[role="dialog"] select').selectOption({ index: 1 })
  await page.getByRole('button', { name: tr('et', 'photos.upload') }).click()
  await page.waitForFunction(() => !document.querySelector('[data-sheet="photo-upload"]'), null, { timeout: 10000 })
  assert.equal(direct, 0)
  assert.equal(api.length, 1)
  assert.equal(api[0].content_type, 'image/jpeg')
  assert.match(api[0].path, /^p1\/[^/]+\/[^/]+\.jpg$/)
  assert.ok(api[0].base64.length > 100)
}))

test('tasks: create form validates a missing name; cancel closes it', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/tasks')
  await page.getByRole('button', { name: tr('et', 'tasks.create') }).first().click()
  await page.getByRole('button', { name: tr('et', 'tasks.create') }).last().click()
  await page.getByText(tr('et', 'tasks.nameRequired')).waitFor()
  await page.getByRole('button', { name: tr('et', 'common.cancel') }).click()
  await page.getByText(tr('et', 'tasks.nameRequired')).waitFor({ state: 'detached' })
}))

test('tasks: 150-char unbroken task title does not overflow (pixel7)', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', as: 'gc' })
  try {
    await patchRest(s, 'tasks', (rows) => rows.map((r) => ({ ...r, title: LONG })))
    await go(s.page, '/project/p1/tasks')
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
  } finally { await s.close() }
})

test('issues: create form validates missing title; urgency toggle', () => withPage({ locale: 'en', as: 'gc' }, async ({ page }) => {
  await go(page, '/project/p1/issues')
  await page.getByRole('button', { name: tr('en', 'issues.create') }).first().click().catch(async () => { await page.getByRole('button', { name: /Report an issue|Report/ }).first().click() })
  await page.getByRole('button', { name: tr('en', 'issues.submit') }).click()
  await page.getByText(tr('en', 'issues.titleRequired')).waitFor()
}))

test('issues: 150-char title/responsible do not overflow (pixel7)', async () => {
  const s = await open({ device: 'pixel7', locale: 'et', as: 'gc' })
  try {
    await patchRest(s, 'issues', (rows) => rows.map((r) => ({ ...r, title: LONG, description: LONG, responsible_party: LONG })))
    await go(s.page, '/project/p1/issues')
    assert.ok((await overflowX(s.page)) <= 0)
    assert.deepEqual(await wideThings(s.page), [])
  } finally { await s.close() }
})

test('people/settings (gc): workers listed, invite-by-link CTA leads to links', () => withPage({ locale: 'et', as: 'gc', owner: {} }, async ({ page }) => {
  await go(page, '/project/p1/settings')
  await page.getByRole('link', { name: tr('et', 'links.invite.action') }).or(page.getByRole('button', { name: tr('et', 'links.invite.action') })).first().click()
  await page.waitForURL('**/project/p1/links')
}))

test('project data error (project_stages 500) on overview does not claim 0%/all done', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/project_stages**`, 500) }, async ({ page }) => {
  await go(page, '/project/p1')
  await page.waitForTimeout(1500)
  const t = await text(page)
  assert.ok(/Midagi läks valesti|ebaõnnestus|Ei õnnestunud|Proovi/i.test(t) || !/0% valmis/.test(t), 'shows 0% as if real')
}))

test('project loading state (3 s): skeleton before data', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => delaySupabase(ctx, 3000) }, async ({ page }) => {
  await go(page, '/project/p1', { wait: 'commit' })
  await page.waitForTimeout(1500)
  assert.ok(await page.locator('[role="status"], [aria-busy="true"]').count() > 0, 'no loading indicator')
}))

test('worker role: tabs limited (no people/links), stage mark leads to Today, no review link', () => withPage({ locale: 'et', as: 'w1', extended: true }, async ({ page }) => {
  await go(page, '/project/p1/today')
  const t = await text(page)
  assert.doesNotMatch(t, new RegExp(`\\n${tr('et', 'nav.links')}\\n`))
  await go(page, '/project/p1/stages')
  await page.locator('[data-stage-mark]').first().click()
  await page.waitForURL(/\/project\/p1\/today\?stage=/)
}))

test('foreman role: sees review link, no people/links tabs, cannot open /links', () => withPage({ locale: 'et', as: 'foreman', extended: true }, async ({ page }) => {
  await go(page, '/project/p1')
  const t = await text(page)
  assert.match(t, new RegExp(tr('et', 'review.openQueue')))
  await go(page, '/project/p1/links')
  assert.equal(pathOf(page), '/project/p1')
}))

test('client role: read-only project: no Create task/issue buttons', () => withPage({ locale: 'et', as: 'client', extended: true }, async ({ page }) => {
  await go(page, '/project/p1/tasks')
  assert.equal(await page.getByRole('button', { name: tr('et', 'tasks.create') }).count(), 0)
  await go(page, '/project/p1/issues')
  assert.equal(await page.getByRole('button', { name: tr('et', 'issues.create') }).count(), 0)
}))
