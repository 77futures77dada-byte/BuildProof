// QA 2027-01 round 4 · history-worker (R3-16): «Muudatuste ajalugu» names the worker who sent the report and the
// person who confirmed it — not only the confirmer. A link worker's name comes from review_queue_link_names
// (a link report has no profile); a stage marked by hand keeps the one name.
// Needs a fixture build at QA_BASE (default http://127.0.0.1:4317).
//   node --test tests/e2e/qa-2027-01/r4-history-worker.test.mjs
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { closeBrowser, go, json, tr, withPage } from './_setup.mjs'

after(closeBrowser)

const now = Date.now()
const iso = (ms) => new Date(now - ms).toISOString()
const HISTORY = [
  { id: 'hx1', old_percent: 60, new_percent: 70, changed_by: 'u-gc', changed_at: iso(3600e3), report_id: 'rx-link' },
  { id: 'hx2', old_percent: 30, new_percent: 60, changed_by: 'u-gc', changed_at: iso(5 * 3600e3), report_id: 'rx-app' },
  { id: 'hx3', old_percent: 20, new_percent: 30, changed_by: 'u-gc', changed_at: iso(30 * 3600e3), report_id: null },
]
const REPORTS = [
  { id: 'rx-link', project_id: 'p1', reporter_id: null, worker_link_id: 'wl-x' },
  { id: 'rx-app', project_id: 'p1', reporter_id: 'u-w1', worker_link_id: null },
]

async function mocks(ctx, { linkNames = true } = {}) {
  ctx.rpcLinkNames = 0
  await ctx.route('**/rest/v1/stage_history**', (r) => (r.request().method() === 'GET' && r.request().url().includes('report_id') ? json(r, HISTORY) : r.fallback()))
  await ctx.route('**/rest/v1/stage_reports**', (r) => {
    const url = r.request().url()
    return r.request().method() === 'GET' && url.includes('worker_link_id') && url.includes('rx-') ? json(r, REPORTS) : r.fallback()
  })
  await ctx.route('**/rest/v1/rpc/review_queue_link_names', (r) => { ctx.rpcLinkNames += 1; return linkNames ? json(r, [{ id: 'wl-x', display_name: 'Kalle Kask' }]) : json(r, { message: 'forbidden' }, 403) })
}

async function openHistory(page, locale) {
  await go(page, '/project/p1/stages')
  await page.getByText(tr(locale, 'stages.history')).first().click()
  const who = page.locator('[data-history-who]')
  await who.first().waitFor({ timeout: 10000 })
  return (await who.allInnerTexts()).map((s) => s.trim())
}

test('R3-16: history names the link worker and the confirmer, the app reporter and the confirmer, a manual mark once', () => withPage({ locale: 'et', as: 'gc',
  setup: (ctx) => mocks(ctx) }, async ({ ctx, page }) => {
  const lines = await openHistory(page, 'et')
  assert.equal(lines.length, 3)
  const sent = (name) => tr('et', 'stages.historySent', { name })
  const confirmedPrefix = tr('et', 'stages.historyConfirmed', { name: '' })
  assert.ok(lines[0].startsWith(sent('Kalle Kask')), lines[0])
  assert.ok(lines[0].includes(confirmedPrefix), lines[0])
  assert.match(lines[1], new RegExp(`^${tr('et', 'stages.historySent', { name: '' })}\\S`), 'the app reporter is named')
  assert.ok(lines[1].includes(confirmedPrefix), lines[1])
  assert.ok(!lines[2].includes(tr('et', 'stages.historySent', { name: '' }).trim()), 'a manual mark has no «sent by»')
  assert.equal(ctx.rpcLinkNames, 1)
}))

test('R3-16: without access to link names the line still says who confirmed', () => withPage({ locale: 'en', as: 'gc',
  setup: (ctx) => mocks(ctx, { linkNames: false }) }, async ({ page }) => {
  const lines = await openHistory(page, 'en')
  assert.ok(lines[0].startsWith(tr('en', 'stages.historySent', { name: tr('en', 'stages.unknownUser') })), lines[0])
  assert.ok(lines[0].includes(tr('en', 'stages.historyConfirmed', { name: '' }).trim()), lines[0])
}))
