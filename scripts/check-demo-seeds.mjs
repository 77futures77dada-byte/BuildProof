import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const specs = [
  { locale: 'ru', email: 'demo-ru@demo.buildproof.test', text: 'Тарту, Вокзали 12 · ремонт квартиры' },
  { locale: 'et', email: 'demo-et@demo.buildproof.test', text: 'Tartu, Vaksali 12 · korteriremont' },
  { locale: 'en', email: 'demo-en@demo.buildproof.test', text: 'Tartu, Vaksali 12 · apartment renovation' },
]

for (const spec of specs) {
  const path = new URL(`supabase/seed/demo_${spec.locale}.sql`, root)
  const sql = await readFile(path, 'utf8')
  const block = sql.match(/v_localized_values\s+text\[\]\s*:=\s*array\[([\s\S]*?)\n\s*\];/i)?.[1]
  assert.ok(block, `${spec.locale}: localized value list is required for static validation`)
  const values = [...block.matchAll(/'((?:''|[^'])*)'/g)].map((match) => match[1].replaceAll("''", "'"))
  assert.ok(values.length >= 20, `${spec.locale}: expected a complete set of localized copy`)
  assert.ok(values.some((value) => value.includes(spec.text)), `${spec.locale}: required project label is missing`)
  assert.ok(sql.includes(spec.email), `${spec.locale}: expected login is missing`)
  assert.ok(sql.includes("'confirmed'"), `${spec.locale}: confirmed reports are required`)
  assert.ok(sql.includes("'%/demo-placeholder/%'"), `${spec.locale}: photo placeholders are required`)
  assert.ok(sql.includes('Demo data structure check failed'), `${spec.locale}: runtime structure checks are required`)
  assert.ok(sql.includes('insert into auth.identities'), `${spec.locale}: password sign-in identity is required`)
  assert.ok(sql.includes('crypt(v_password,gen_salt'), `${spec.locale}: password must be hashed at run time`)
  assert.ok(sql.includes('digest(v_worker_token'), `${spec.locale}: worker token must be stored as a hash`)
  assert.ok(sql.includes('digest(v_client_token'), `${spec.locale}: client token must be stored as a hash`)
  assert.ok(sql.includes('truncate table pg_temp.demo_credentials'), `${spec.locale}: reruns must clear prior result secrets`)
  assert.equal((sql.match(/\$demo\$/g) ?? []).length, 2, `${spec.locale}: PL/pgSQL block delimiters must balance`)
  assert.match(sql, /^begin;[\s\S]*^commit;\s*select email,password,worker_link_token,client_link_token from pg_temp\.demo_credentials;\s*$/m,
    `${spec.locale}: single-file transaction and final credential result are required`)

  for (const value of values) {
    if (spec.locale === 'ru') assert.doesNotMatch(value, /[A-Za-z]/, `Russian seed contains Latin: ${value}`)
    else assert.doesNotMatch(value, /[А-Яа-яЁё]/, `${spec.locale} seed contains Cyrillic: ${value}`)
    assert.doesNotMatch(value, /(^|[^\p{L}])(test|тест)([^\p{L}]|$)/iu, `${spec.locale} seed contains a forbidden word: ${value}`)
  }
  assert.doesNotMatch(sql, /v_password\s*:?=\s*'[^']+'/i, `${spec.locale}: password must be generated at run time`)
  console.log(`${spec.locale}: ${values.length} localized strings pass alphabet/placeholder checks`)
}
