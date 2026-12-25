// Only the disposable local stack. TEST bundles intentionally fail to guarantee rollback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const config = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: 'pipe' }))
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config.DB_URL).hostname), 'Only loopback database allowed')
function execute(input) {
  try {
    return { ok: true, text: execFileSync('psql', [config.DB_URL, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (error) { return { ok: false, text: String(error.stderr) } }
}
function snapshot() {
  // Hash rowsets in PostgreSQL so password hashes/tokens cannot appear in assertion output.
  const protectedTables = ['public.companies', 'public.profiles', 'public.projects', 'public.project_stages',
    'public.stage_reports', 'public.stage_history', 'public.photos', 'public.worker_links', 'public.client_links',
    'public.project_stage_client_visibility', 'auth.users', 'auth.identities', 'storage.objects']
  const rowsets = protectedTables.map(table => `'${table}',(select md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text)::text,'[]')) from ${table} r)`).join(',')
  const result = execute(`select jsonb_build_object(
    'functions',(select jsonb_agg(pg_get_functiondef(p.oid) order by p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'),
    'policies',(select jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname) from pg_policies p where schemaname in ('public','storage')),
    'companies',(select count(*) from public.companies),'users',(select count(*) from auth.users),
    'projects',(select count(*) from public.projects),'photos',(select count(*) from public.photos),
    'existing_data',jsonb_build_object(${rowsets}));`)
  assert.ok(result.ok, 'catalog snapshot succeeds')
  return result.text
}
const before = snapshot()
for (const [number, count] of [['031', 77], ['032', 7], ['033', 8], ['034', 13], ['035', 6]]) {
  const result = execute(readFileSync(`supabase/${number}_TEST_with_rollback.sql`, 'utf8'))
  assert.equal(result.ok, false, `${number}: SQL Editor test must raise intentional rollback exception`)
  assert.ok(result.text.includes(`${number} PASSED / ПРОШЛО: ${count}/${count}`), `${number} TEST failed: ${result.text.slice(0, 4000)}`)
  assert.equal(snapshot(), before, `${number}: no schema, policy or fixture changes persisted`)
  console.log(`PASS: ${number} TEST reports ${count}/${count} and rolls everything back`)
}
const test032 = readFileSync('supabase/032_TEST_with_rollback.sql', 'utf8')
for (const [label, changed] of [
  ['failed assertion/plan', test032.replace('select plan(7);', 'select plan(8);')],
  ['runtime error', test032.replace('select plan(7);', 'select 1/0; select plan(7);')],
]) {
  const result = execute(changed)
  assert.ok(!result.ok && result.text.includes('032 FAILED / УПАЛО:'), `${label}: must report failure`)
  assert.equal(snapshot(), before, `${label}: rollback still guaranteed`)
}
console.log('PASS: SQL Editor wrapper honestly reports failed plans and runtime errors')
for (let pass = 1; pass <= 2; pass++) {
  for (const number of ['031', '032', '033', '034', '035']) {
    const result = execute(readFileSync(`supabase/${number}_APPLY.sql`, 'utf8'))
    assert.ok(result.ok, `${number} APPLY pass ${pass}: ${result.text.slice(0, 3000)}`)
  }
}
console.log('PASS: 031-035 APPLY repeated twice on the disposable local database')
