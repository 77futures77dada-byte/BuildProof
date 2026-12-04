// Demo object «Tartu, Vaksali 12» / «Тарту, Вокзали 12» for the landing screenshots
// (docs/screens/landing/capture.mjs), one data set per landing language.
//
// Kept apart from scripts/lib/fixtures.mjs on purpose: the check fixtures stay
// exactly as they are. This file takes them, renames project p1 to the demo
// object, swaps the photo for a plainly labelled demo tile and rewrites every
// piece of user data (people, firms, objects, issues, tasks, captions) into the
// language of the screenshot, so a screenshot never mixes two languages. Stage
// names stay the Russian template names stored in the DB: the app itself shows
// them through stageLabel() in the page language.
// Everything here is demo data shown with the caption «Демо-объект» — no real
// client, person or site. Nothing in this file ships in the app.
import { STORAGE_KEY, SUPA, TABLES, query, session, users } from './fixtures.mjs'

export const DEMO_LANGS = ['et', 'en', 'ru']

/** The demo object's name as the landing caption writes it in each language. */
export const DEMO_NAMES = {
  et: 'Tartu, Vaksali 12 · korteriremont',
  en: 'Tartu, Vaksali 12 · apartment renovation',
  ru: 'Тарту, Вокзали 12 · ремонт квартиры',
}
const DEMO_ADDRESSES = { et: 'Tartu, Vaksali 12', en: 'Tartu, Vaksali 12', ru: 'Тарту, Вокзали 12' }
const DEMO_COMPANIES = { et: 'Tartu Ehitus', en: 'Tartu Construction', ru: 'Тарту Строй' }
const DEMO_OWNERS = { et: 'Andres Tamm', en: 'Andres Tamm', ru: 'Андрей Тамм' }

/**
 * User data of the check fixtures in Estonian and English (keyed by the
 * Russian fixture value). Estonian people, firms and places keep their
 * Estonian spelling in both Latin-script languages.
 */
const DATA = {
  // people
  'Андрес Тамм': { et: 'Andres Tamm', en: 'Andres Tamm' },
  'Март Сепп': { et: 'Mart Sepp', en: 'Mart Sepp' },
  'Яан Ламп': { et: 'Jaan Lamp', en: 'Jaan Lamp' },
  'Тоомас Вийк': { et: 'Toomas Viik', en: 'Toomas Viik' },
  'Пирет Каск': { et: 'Piret Kask', en: 'Piret Kask' },
  // firms
  'Тамм Эхитус OÜ': { et: 'Tamm Ehitus OÜ', en: 'Tamm Ehitus OÜ' },
  'Каск OÜ': { et: 'Kask OÜ', en: 'Kask OÜ' },
  'Поставщик': { et: 'Tarnija', en: 'Supplier' },
  // other objects (the project list, the switcher)
  'Квартира, Каламая': { et: 'Korter, Kalamaja', en: 'Flat, Kalamaja' },
  'Таллин, Вана-Каламая 8-4': { et: 'Tallinn, Vana-Kalamaja 8-4', en: 'Tallinn, Vana-Kalamaja 8-4' },
  'Склад, Раэ': { et: 'Ladu, Rae', en: 'Warehouse, Rae' },
  'Юри, Аавику 3': { et: 'Jüri, Aaviku 3', en: 'Jüri, Aaviku 3' },
  'Сауна, Харку': { et: 'Saun, Harku', en: 'Sauna, Harku' },
  'Харку, Метса 5': { et: 'Harku, Metsa 5', en: 'Harku, Metsa 5' },
  'Дом, Сауэ': { et: 'Maja, Saue', en: 'House, Saue' },
  'Сауэ, Каре 14': { et: 'Saue, Kare 14', en: 'Saue, Kare 14' },
  // issues
  'Нет ПВХ-труб, доставка не пришла': { et: 'PVC-torud puudu, tarne ei jõudnud kohale', en: 'No PVC pipes, the delivery did not arrive' },
  'Протекает временная кровля': { et: 'Ajutine katus laseb läbi', en: 'The temporary roof leaks' },
  'Не хватает арматуры Ø12': { et: 'Armatuuri Ø12 on puudu', en: 'Short of Ø12 rebar' },
  'Мусор у ворот': { et: 'Prügi värava juures', en: 'Rubbish at the gate' },
  // tasks
  'Закончить обрешётку': { et: 'Roovitus lõpetada', en: 'Finish the battens' },
  'Поставить окна на втором этаже': { et: 'Teise korruse aknad paigaldada', en: 'Fit the upstairs windows' },
  'Разводка кабеля, кухня': { et: 'Kaablite vedu, köök', en: 'Cable runs, kitchen' },
  // photo captions
  'Стропила, северная сторона': { et: 'Sarikad, põhjakülg', en: 'Rafters, north side' },
  'Окна, 3 из 8': { et: 'Aknad, 3 / 8', en: 'Windows, 3 of 8' },
  'Каркас принят': { et: 'Karkass vastu võetud', en: 'Frame accepted' },
}

/** Stage template names are DB data the app translates itself — never rewritten here. */
const KEEP_KEYS = new Set(['stage_templates'])

function localize(value, lang, key = '') {
  if (lang === 'ru' || KEEP_KEYS.has(key)) return value
  if (typeof value === 'string') return DATA[value]?.[lang] ?? value
  if (Array.isArray(value)) return value.map((v) => localize(v, lang, key))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, localize(v, lang, k)]))
  return value
}

/** The check fixtures in `lang`, with project p1 renamed to the demo object. */
export function demoTables(lang = 'ru') {
  const name = DEMO_NAMES[lang] ?? DEMO_NAMES.ru
  const rename = (row) => (row.id === 'p1' ? { ...row, name, address: DEMO_ADDRESSES[lang] ?? DEMO_ADDRESSES.ru } : row)
  const t = localize(TABLES, lang)
  return {
    ...t,
    profiles: t.profiles.map((p) => ({
      ...p,
      locale: lang,
      ...(p.id === 'u-gc' ? { full_name: DEMO_OWNERS[lang] ?? DEMO_OWNERS.ru, email: `demo-${lang}@demo.buildproof.test` } : {}),
    })),
    companies: t.companies.map((company) => company.id === 'c1' ? { ...company, name: DEMO_COMPANIES[lang] ?? DEMO_COMPANIES.ru } : company),
    projects: t.projects.map(rename),
    project_access: t.project_access.map((row) => ({ ...row, project: rename(row.project) })),
    stage_reports: t.stage_reports.map((row) => (row.project_id === 'p1' ? { ...row, projects: { name } } : row)),
  }
}

const PHOTO_LABEL = { et: 'demofoto', en: 'demo photo', ru: 'демо-фото' }

/** A neutral tile in place of a site photo, labelled as a demo (no stock or generated imagery). */
export function demoPhotoSvg(lang = 'ru') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#dfe6ee"/>
<g fill="none" stroke="#6b829c" stroke-width="2"><path d="M60 230H340M90 230V150L200 80L310 150V230M90 150H310M200 80V230M145 150L200 230M255 150L200 230"/></g>
<text x="200" y="272" text-anchor="middle" font-family="monospace" font-size="18" fill="#4a5f78">${PHOTO_LABEL[lang] ?? PHOTO_LABEL.ru}</text></svg>`
}

/** Same contract as installFixtures() in fixtures.mjs, answering from demoTables(lang) in `lang`. */
export async function installDemoFixtures(ctx, { as = 'gc', lang = 'ru' } = {}) {
  const tables = demoTables(lang)
  const base = users[as] ?? null
  const profile = base ? tables.profiles.find((p) => p.id === base.id) ?? base : null
  // The owner screenshot session mirrors the matching seeded login. Worker
  // screenshots remain link-role fixtures; no worker Auth account is created.
  const me = profile ? { ...profile, ...(as === 'gc' ? { email: `demo-${lang}@demo.buildproof.test` } : {}) } : null
  const photo = demoPhotoSvg(lang)
  await ctx.addInitScript(([key, value, l]) => {
    try {
      // the stored device choice wins over the profile locale (src/lib/locale.ts)
      localStorage.setItem('buildproof.locale', l)
      if (value) localStorage.setItem(key, value)
    } catch {}
  }, [STORAGE_KEY, me ? JSON.stringify(session(me)) : null, lang])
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
    if (url.pathname.startsWith('/storage/v1/object/')) return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: photo })
    if (url.pathname.startsWith('/rest/v1/rpc/')) return json(null)
    if (url.pathname.startsWith('/rest/v1/')) {
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return json([])
      const table = url.pathname.split('/')[3]
      const rows = query(table, url.searchParams, me, tables)
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      if (single) return rows.length ? json(rows[0]) : json({ code: 'PGRST116', message: 'no rows' }, 406)
      return json(rows)
    }
    return json({})
  })
  return me
}
