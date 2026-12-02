// Demo object «Выру, Юри 8» for the landing screenshots (docs/screens/landing/capture.mjs).
//
// Kept apart from scripts/lib/fixtures.mjs on purpose: the check fixtures stay
// exactly as they are. This file takes them, renames project p1 to the demo
// object and swaps the photo for a plainly labelled demo tile. Everything here
// is demo data shown with the caption «Демо-объект» — no real client, person or
// site. Nothing in this file ships in the app.
import { STORAGE_KEY, SUPA, TABLES, query, session, users } from './fixtures.mjs'

export const DEMO_NAME = 'Выру, Юри 8'
const rename = (row) => (row.id === 'p1' ? { ...row, name: DEMO_NAME, address: DEMO_NAME } : row)

/** A neutral tile in place of a site photo, labelled as a demo (no stock or generated imagery). */
export const DEMO_PHOTO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#dfe6ee"/>
<g fill="none" stroke="#6b829c" stroke-width="2"><path d="M60 230H340M90 230V150L200 80L310 150V230M90 150H310M200 80V230M145 150L200 230M255 150L200 230"/></g>
<text x="200" y="272" text-anchor="middle" font-family="monospace" font-size="18" fill="#4a5f78">демо-фото</text></svg>`

export const DEMO_TABLES = {
  ...TABLES,
  projects: TABLES.projects.map(rename),
  project_access: TABLES.project_access.map((row) => ({ ...row, project: rename(row.project) })),
  stage_reports: TABLES.stage_reports.map((row) => (row.project_id === 'p1' ? { ...row, projects: { name: DEMO_NAME } } : row)),
}

/** Same contract as installFixtures() in fixtures.mjs, answering from DEMO_TABLES. */
export async function installDemoFixtures(ctx, { as = 'gc' } = {}) {
  const me = users[as] ?? null
  await ctx.addInitScript(([key, value]) => {
    try {
      localStorage.setItem('buildproof.locale', 'ru')
      if (value) localStorage.setItem(key, value)
    } catch {}
  }, [STORAGE_KEY, me ? JSON.stringify(session(me)) : null])
  await ctx.route(`${SUPA}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname.startsWith('/auth/v1/user')) return me ? json(session(me).user) : json({ message: 'no session' }, 401)
    if (url.pathname.startsWith('/auth/v1/')) return json({})
    if (url.pathname.startsWith('/storage/v1/object/sign/') && req.method() === 'POST') {
      const { paths = [] } = req.postDataJSON() ?? {}
      return json(paths.map((p) => ({ path: p, signedURL: `/object/sign/project-photos/${p}?token=fixture`, error: null })))
    }
    if (url.pathname.startsWith('/storage/v1/object/')) return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: DEMO_PHOTO_SVG })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return json(null)
    if (url.pathname.startsWith('/rest/v1/')) {
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return json([])
      const table = url.pathname.split('/')[3]
      const rows = query(table, url.searchParams, me, DEMO_TABLES)
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      if (single) return rows.length ? json(rows[0]) : json({ code: 'PGRST116', message: 'no rows' }, 406)
      return json(rows)
    }
    return json({})
  })
  return me
}
