import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { withPage, open, go, text, pathOf, tr, SUPA, failRoute, delaySupabase, patchRest, json, overflowX, wideThings, LONG, closeBrowser } from './_setup.mjs'
after(closeBrowser)

for (const device of ['desktop', 'pixel7']) for (const locale of ['et', 'en']) {
  test(`dashboard gc ${device}/${locale}: groups, projects, no overflow/errors`, () => withPage({ device, locale, as: 'gc' }, async ({ page, errors }) => {
    await go(page, '/dashboard')
    const t = await text(page)
    assert.match(t, new RegExp(tr(locale, 'dashboard.groupActive')))
    assert.match(t, new RegExp(tr(locale, 'dashboard.groupPaused')))
    assert.ok(t.includes('0%'), '0% project shown')
    assert.ok(await page.getByRole('button', { name: tr(locale, 'dashboard.createProject') }).isVisible())
    assert.ok((await overflowX(page)) <= 0)
    assert.deepEqual(errors, [])
  }))
}

test('dashboard empty company (ET): empty state, create form, name validation', () => withPage({ locale: 'et', as: 'empty' }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('et', 'dashboard.empty.action') }).click()
  await page.getByText(tr('et', 'createProject.heading')).waitFor()
  await page.getByRole('button', { name: tr('et', 'createProject.submit') }).click()
  await page.getByText(tr('et', 'createProject.nameRequired')).waitFor()
  // whitespace-only name is also refused
  await page.getByLabel(tr('et', 'createProject.name')).fill('    ')
  await page.getByRole('button', { name: tr('et', 'createProject.submit') }).click()
  await page.getByText(tr('et', 'createProject.nameRequired')).waitFor()
}))

test('dashboard empty (EN): successful create goes to /project/<id>', () => withPage({ locale: 'en', as: 'empty', setup: (ctx) => ctx.route(`${SUPA}/rest/v1/rpc/create_project_with_stages`, (r) => json(r, 'p4')) }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('en', 'dashboard.empty.action') }).click()
  await page.getByLabel(tr('en', 'createProject.name')).fill('Test house')
  await page.getByRole('button', { name: tr('en', 'createProject.submit') }).click()
  await page.waitForURL('**/project/p4')
}))

test('create project: RPC 500 shows error, keeps typed values, button usable again', () => withPage({ locale: 'et', as: 'empty', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/rpc/create_project_with_stages`, 500, { message: 'permission denied for table projects' }) }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('et', 'dashboard.empty.action') }).click()
  await page.getByLabel(tr('et', 'createProject.name')).fill('Maja 1')
  const submit = page.getByRole('button', { name: tr('et', 'createProject.submit') })
  await submit.click()
  await page.locator('[role="alert"]').first().waitFor()
  assert.equal(await page.getByLabel(tr('et', 'createProject.name')).inputValue(), 'Maja 1')
  assert.ok(await submit.isEnabled())
  const msg = await page.locator('[role="alert"]').first().innerText()
  assert.doesNotMatch(msg, /permission denied|projects/i, 'raw DB error leaked to the user')
}))

test('create project: 150-char unbroken name does not overflow the form (pixel7)', () => withPage({ device: 'pixel7', locale: 'et', as: 'empty' }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('et', 'dashboard.empty.action') }).click()
  await page.getByLabel(tr('et', 'createProject.name')).fill(LONG)
  await page.getByLabel(tr('et', 'createProject.address')).fill(LONG)
  assert.ok((await overflowX(page)) <= 0)
}))

test('dashboard loading state (3 s delay): skeleton visible, then data', () => withPage({ locale: 'et', as: 'gc', setup: (ctx) => delaySupabase(ctx, 3000) }, async ({ page }) => {
  await go(page, '/dashboard', { wait: 'commit' })
  await page.locator(`[role="status"][aria-label="${tr('et', 'dashboard.loading')}"]`).waitFor({ timeout: 8000 })
  await page.getByText(tr('et', 'dashboard.groupActive')).waitFor({ timeout: 15000 })
}))

for (const mode of [500, 'abort']) {
  test(`dashboard error state (projects ${mode}): message + retry, no raw error`, () => withPage({ locale: 'en', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/projects**`, mode) }, async ({ page }) => {
    await go(page, '/dashboard')
    const retry = page.getByRole('button', { name: tr('en', 'common.retry') })
    await retry.waitFor({ timeout: 20000 }) // network abort: the SDK retries for ~10 s first
    assert.doesNotMatch(await text(page), /Failed to fetch|TypeError|PGRST|boom/)
  }))
}

// QA-05-1 (R1-15): fixed in claude/qa-fix-dashboard-states (ac956a1); the todo is removed (R3, the test passes on 48f4d1f).
test('dashboard error state: must not claim "all is well" while the list failed to load', () => withPage({ locale: 'en', as: 'gc', setup: (ctx) => failRoute(ctx, `${SUPA}/rest/v1/projects**`, 500) }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('en', 'common.retry') }).waitFor()
  assert.doesNotMatch(await text(page), /All is well/)
}))

test('dashboard: 130-char unbroken project name does not overflow (pixel7, 1440)', async () => {
  for (const device of ['pixel7', 'desktop']) {
    const s = await open({ device, locale: 'et', as: 'gc' })
    try {
      await patchRest(s, 'project_access', (rows) => rows.map((r) => ({ ...r, project: { ...r.project, name: LONG, address: LONG } })))
      await patchRest(s, 'projects', (rows) => rows.map((r) => ({ ...r, name: LONG, address: LONG })))
      await go(s.page, '/dashboard')
      assert.ok((await overflowX(s.page)) <= 0, `${device}: page overflow`)
      assert.deepEqual(await wideThings(s.page), [], `${device}: element sticks out`)
    } finally { await s.close() }
  }
})

test('dashboard worker: pick-project list, no create button', () => withPage({ locale: 'en', as: 'w1', extended: true }, async ({ page }) => {
  await go(page, '/dashboard')
  assert.ok(await page.getByText(tr('en', 'dashboard.pickProject')).isVisible())
  assert.equal(await page.getByRole('button', { name: tr('en', 'dashboard.createProject') }).count(), 0)
}))

/** Owner decision 5 (r1-summary §7, round 2; claude/qa-fix-client-page + Codex C1): a client account sees no project data. */
async function clientSeesNothing(page, where) {
  await page.getByRole('button', { name: tr('et', 'common.signOut') }).first().waitFor()
  const t = await text(page)
  assert.doesNotMatch(t, /Tartu, Vaksali 12|Частный дом/, `${where}: project data`)
  assert.equal(await page.getByRole('button', { name: tr('et', 'dashboard.createProject') }).count(), 0, `${where}: create button`)
  assert.equal(await page.locator('[data-links], [data-review-row], [data-tariff-days]').count(), 0, `${where}: page content`)
}
const CLIENT_ROUTES = ['/dashboard', '/tariff', '/review']

// R3: the client role used to see the project list and be bounced to /dashboard; owner decision 5 removed client
// accounts (only the /c link). The r1 test is split: foreman (unchanged), client «no data» (passes), client screen (todo R3-1).
test('dashboard foreman: no create button, projects listed', () => withPage({ locale: 'et', as: 'foreman', extended: true }, async ({ page }) => {
  await go(page, '/dashboard')
  assert.equal(await page.getByRole('button', { name: tr('et', 'dashboard.createProject') }).count(), 0)
  assert.match(await text(page), /Tartu, Vaksali 12/)
}))

test('client account (decision 5): no project data, create button, tariff or review on /dashboard, /tariff, /review', async () => {
  for (const p of CLIENT_ROUTES) await withPage({ locale: 'et', as: 'client', extended: true }, async ({ page }) => {
    await go(page, p)
    await clientSeesNothing(page, p)
  })
})

test('client account (decision 5): /dashboard, /tariff, /review show the closed-account screen', { todo: 'R3-1 client account sees «company not configured» instead of the closed-account screen (ProtectedRoute.tsx:83 unreachable: profile.ts:11 isProfileConfigured rejects client at ProtectedRoute.tsx:77)' }, async () => {
  for (const p of CLIENT_ROUTES) await withPage({ locale: 'et', as: 'client', extended: true }, async ({ page }) => {
    await go(page, p)
    await page.locator('[data-client-account-closed]').waitFor({ timeout: 10000 })
  })
})

test('dashboard worker without any project: empty message + reload button', async () => {
  const s = await open({ locale: 'et', as: 'w1', extended: true })
  try {
    await patchRest(s, 'project_access', () => [])
    await go(s.page, '/dashboard')
    await s.page.getByText(tr('et', 'dashboard.emptyWorker')).waitFor()
    assert.ok(await s.page.getByRole('button', { name: tr('et', 'common.reload') }).isVisible())
  } finally { await s.close() }
})

test('dashboard: single-project worker is sent straight to /project/<id>/today', async () => {
  const s = await open({ locale: 'et', as: 'w1', extended: true })
  try {
    await patchRest(s, 'project_access', (rows) => rows.slice(0, 1))
    await go(s.page, '/dashboard')
    await s.page.waitForURL(/\/project\/p\d\/today/)
  } finally { await s.close() }
})

test('dashboard: sign-out returns to /login', () => withPage({ locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/dashboard')
  await page.getByRole('button', { name: tr('et', 'common.signOut') }).first().click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: new RegExp(tr('et', 'common.signOut')) })
  if (await confirm.count()) await confirm.first().click()
  await page.waitForURL('**/login', { timeout: 8000 })
}))

test('tariff (ET/EN): table 29/58/87/99 and back link', async () => {
  for (const locale of ['et', 'en']) await withPage({ locale, as: 'gc' }, async ({ page, errors }) => {
    await go(page, '/tariff')
    const t = await text(page)
    for (const n of ['29', '58', '87', '99']) assert.ok(t.includes(n), `${locale}: ${n}`)
    assert.deepEqual(errors, [])
    await page.getByRole('link', { name: tr(locale, 'notFound.toProjects') }).last().click()
    await page.waitForURL('**/dashboard')
  })
})

test('tariff pixel7: no horizontal overflow', () => withPage({ device: 'pixel7', locale: 'et', as: 'gc' }, async ({ page }) => {
  await go(page, '/tariff')
  assert.ok((await overflowX(page)) <= 0)
}))

// R3: the client half of this r1 test moved to the «client account (decision 5)» tests above.
test('role guards: worker is bounced from /tariff and /review to /dashboard', async () => {
  for (const p of ['/tariff', '/review']) await withPage({ locale: 'et', as: 'w1', extended: true }, async ({ page }) => {
    await go(page, p)
    assert.equal(pathOf(page), '/dashboard', `w1 ${p}`)
  })
})
