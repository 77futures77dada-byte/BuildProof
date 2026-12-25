// Disposable Supabase only. Credentials and generated seed result grids stay in memory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { createPhotoUploadHandler } from '../api/photo-upload.ts'

const config = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }))
for (const key of ['API_URL', 'DB_URL']) {
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config[key]).hostname), 'Only loopback Supabase is allowed')
}
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(config.API_URL, config.SERVICE_ROLE_KEY, options)
const anonymous = createClient(config.API_URL, config.ANON_KEY, options)
const signup = await anonymous.auth.signUp({ email: `closed-${randomUUID()}@r4-local.test`, password: randomBytes(32).toString('hex') })
assert.equal(signup.error?.code, 'signup_disabled', 'public registration stays closed while existing users can sign in')
function sql(query) {
  try { return execFileSync('psql', [config.DB_URL, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim() }
  catch { throw new Error('Local SQL fixture/assertion failed; no credential-bearing SQL output is printed') }
}
async function good(result, label) {
  const { data, error } = await result
  if (error) throw new Error(`${label}: ${error.code ?? error.status ?? 'request failed'} ${error.message}`)
  return data
}
async function account(label) {
  const email = `${label}-${randomUUID()}@r4-local.test`, password = randomBytes(32).toString('hex')
  const { user } = await good(admin.auth.admin.createUser({ email, password, email_confirm: true }), 'create fixture account')
  const client = createClient(config.API_URL, config.ANON_KEY, options)
  await good(client.auth.signInWithPassword({ email, password }), 'fixture sign-in')
  return { id: user.id, client }
}
console.log('R4 local: setting up two isolated companies')
const a = randomUUID(), b = randomUUID(), pa = randomUUID(), pb = randomUUID(), stage = randomUUID()
const owner = await account('owner'), other = await account('other')
sql(`insert into public.companies(id,name,trial_ends_at) values ('${a}','R4 A',public.trial_end_tallinn(now())),('${b}','R4 B',public.trial_end_tallinn(now()));
insert into public.profiles(id,company_id,role,full_name) values ('${owner.id}','${a}','gc','R4 owner'),('${other.id}','${b}','gc','Other owner');
insert into public.projects(id,company_id,name) values ('${pa}','${a}','Local A'),('${pb}','${b}','Local B');
insert into public.project_stages(id,project_id,custom_name,progress_percent) values ('${stage}','${pa}','Stage',80);`)
const token = randomBytes(32).toString('hex')
const link = await good(admin.rpc('create_worker_link', { p_project_id: pa, p_created_by: owner.id, p_display_name: 'Local worker',
  p_token_hash: createHash('sha256').update(token).digest('hex'), p_expires_at: new Date(Date.now() + 30 * 86400000).toISOString() }), 'worker link')
const jpeg = readFileSync('supabase/seed/photos/1.jpg')
const uploadHandler = createPhotoUploadHandler(() => ({ admin, caller: token => createClient(config.API_URL, config.ANON_KEY,
  { ...options, global: { headers: { Authorization: `Bearer ${token}` } } }) }))
async function uploadApi(client, path, bytes) {
  const { data } = await client.auth.getSession()
  const response = { code: 0, body: null, status(code) { this.code = code; return this }, json(body) { this.body = body } }
  await uploadHandler({ method: 'POST', headers: { authorization: `Bearer ${data.session.access_token}` },
    body: { path, content_type: 'image/jpeg', base64: bytes.toString('base64') } }, response)
  return response
}
assert.equal((await uploadApi(owner.client, `${pa}/${stage}/valid.jpg`, jpeg)).code, 201, 'real session uploads through validated API')
assert.equal((await uploadApi(owner.client, `${pa}/${stage}/valid.jpg`, jpeg)).code, 409, 'same path is an idempotent retry conflict')
assert.equal((await uploadApi(other.client, `${pa}/${stage}/foreign.jpg`, jpeg)).code, 403, 'foreign account denied by live RLS')
assert.equal((await uploadApi(owner.client, `${pa}/${stage}/html.jpg`, Buffer.from('<html>spoof</html>'))).code, 400, 'API also rejects MIME spoof')
await good(admin.storage.from('project-photos').upload(`${pb}/keep.jpg`, jpeg, { contentType: 'image/jpeg' }), 'other company photo')
console.log('R4 local: explicit decrease through reserve, upload, submit and owner review')
for (const [percent, reason, expected] of [[70, 'count_error', 'accepted'], [30, 'demolition', 'pending']]) {
  const requestId = randomUUID(), path = `${pa}/worker-links/${link}/${randomUUID()}.jpg`
  await good(admin.rpc('reserve_worker_link_report_upload', { p_token: token, p_client_request_id: requestId }), 'reserve decrease')
  await good(admin.storage.from('project-photos').upload(path, jpeg, { contentType: 'image/jpeg' }), 'upload report photo')
  const result = await good(admin.rpc('submit_worker_link_report', { p_token: token, p_stage_id: stage, p_claimed_percent: percent,
    p_taken_at: new Date().toISOString(), p_device_time: new Date().toISOString(), p_photo_paths: [path],
    p_content_hash: null, p_client_request_id: requestId, p_decrease_reason: reason }), 'submit decrease')
  assert.equal(result.status, expected)
  if (expected === 'pending') {
    assert.equal(sql(`select progress_percent from public.project_stages where id='${stage}'`), '70', 'pending decrease waits for review')
    await good(owner.client.rpc('review_stage_report', { p_report_id: result.report_id, p_confirm: true }), 'review decrease')
  }
  assert.equal(sql(`select progress_percent from public.project_stages where id='${stage}'`), String(percent), 'stage actually moves')
  assert.equal(sql(`select reason from public.stage_history where report_id='${result.report_id}'`), reason, 'history records decrease reason')
}
console.log('PASS: accepted decrease 80 -> 70; reviewed decrease 70 -> 30, with history')

console.log('R4 local: direct authenticated Storage MIME spoof')
const spoofPath = `${pa}/${stage}/spoof.jpg`
const spoof = await owner.client.storage.from('project-photos').upload(spoofPath, Buffer.from('<html>not an image</html>'), { contentType: 'image/jpeg' })
// Keep testing deletion even when this probe exposes a bug; fail at the end.
const spoofRejected = !!spoof.error
console.log(spoofRejected ? 'PASS: direct MIME spoof rejected' : 'FAIL: direct Storage accepted HTML bytes declared as image/jpeg')

console.log('R4 local: actual deletion CLI, including bytes, Auth and retry')
sql(`update public.projects set status='paused' where id='${pa}';`)
assert.equal((await uploadApi(owner.client, `${pa}/${stage}/paused.jpg`, jpeg)).code, 409, 'paused project denied')
const deletionEnv = { ...process.env, SUPABASE_URL: config.API_URL, SUPABASE_SERVICE_ROLE_KEY: config.SERVICE_ROLE_KEY }
function deleteCli(execute) {
  try {
    return execFileSync(process.execPath, ['scripts/delete-company.mjs', a, ...(execute ? ['--execute', 'R4 local CI'] : [])],
      { env: deletionEnv, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
  } catch (error) { throw new Error(`delete-company CLI failed: ${String(error.stderr).slice(0, 1000)}`) }
}
assert.match(deleteCli(false), /dry_run: true/)
assert.equal(sql(`select count(*) from public.companies where id='${a}'`), '1', 'dry run preserves company')
assert.match(deleteCli(true), /completed/)
assert.match(deleteCli(true), /completed/, 'retry is idempotent')
assert.equal(sql(`select count(*) from public.companies where id='${a}'`), '0')
assert.equal(sql(`select count(*) from storage.objects where bucket_id='project-photos' and name like '${pa}/%'`), '0')
assert.equal(sql(`select count(*) from auth.users where id='${owner.id}'`), '0')
assert.equal(sql(`select status from public.company_deletion_jobs where company_id='${a}'`), 'completed')
assert.equal(sql(`select count(*) from public.companies where id='${b}'`), '1', 'other firm preserved')
await good(admin.storage.from('project-photos').download(`${pb}/keep.jpg`), 'other company bytes preserved')
await good(admin.auth.admin.getUserById(other.id), 'other Auth user preserved')
console.log('PASS: CLI dry-run, paused company deletion, Storage/Auth cleanup, retry and tenant isolation')

console.log('R4 local: all three complete demo seeds, including a second run')
for (const [locale, suffix] of [['ru', '1'], ['et', '2'], ['en', '3']]) {
  const company = `a1500000-0000-4000-8000-00000000000${suffix}`
  const seed = readFileSync(`supabase/seed/demo_${locale}.sql`, 'utf8')
  sql(seed) // Includes a secret result grid: captured and discarded, never logged.
  const passwordBefore = sql(`select encrypted_password from auth.users where email='demo-${locale}@demo.buildproof.test'`)
  const pid = sql(`select project_id from public.worker_links where project_id in (select id from public.projects where company_id='${company}') limit 1`)
  const sid = sql(`select ps.id from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id where ps.project_id='${pid}' order by st.sort_order limit 1`)
  const path = `${pid}/published-${locale}.jpg`
  await good(admin.storage.from('project-photos').upload(path, jpeg, { contentType: 'image/jpeg' }), 'published demo photo')
  sql(`insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values('${pid}','${sid}',true,true)
    on conflict(project_id,project_stage_id) do update set visible=true,photos_visible=true;
    update public.photos set storage_path='${path}' where project_stage_id='${sid}';
    update public.project_stages set progress_percent=77 where id='${sid}';
    insert into public.worker_links(project_id,created_by,display_name,token_hash,expires_at,revoked_at)
      select '${pid}',created_by,'QA r3 revoked worker',encode(extensions.digest(gen_random_uuid()::text,'sha256'),'hex'),now()+interval '1 day',now()
      from public.worker_links where project_id='${pid}' limit 1;
    insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at,revoked_at)
      select '${pid}',created_by,'QA r3 revoked client',encode(extensions.digest(gen_random_uuid()::text,'sha256'),'hex'),now()+interval '1 day',now()
      from public.client_links where project_id='${pid}' limit 1;`)
  const snapshot = () => sql(`select jsonb_build_object('photos',(select jsonb_agg(to_jsonb(p) order by p.id) from public.photos p where project_stage_id='${sid}'),
    'reports',(select jsonb_agg(to_jsonb(r)-'worker_link_id' order by r.id) from public.stage_reports r where project_stage_id='${sid}' and status='confirmed'))`)
  const before = snapshot()
  const oldLinks = sql(`select string_agg(id::text,',') from (select id from public.worker_links where project_id='${pid}' union all select id from public.client_links where project_id='${pid}') links`)
  sql(seed)
  assert.ok(passwordBefore === sql(`select encrypted_password from auth.users where email='demo-${locale}@demo.buildproof.test'`), 'reseed preserves password')
  // Pending demo reports may be regenerated; confirmed public material must be identical.
  const after = JSON.parse(snapshot()), original = JSON.parse(before)
  assert.deepEqual(after.reports, original.reports, `${locale}: published confirmed reports unchanged`)
  assert.ok(original.photos.every(photo => after.photos.some(saved => JSON.stringify(saved) === JSON.stringify(photo))), `${locale}: all published photo rows retained`)
  assert.equal(sql(`select progress_percent from public.project_stages where id='${sid}'`), '77')
  assert.equal(sql(`select visible and photos_visible from public.project_stage_client_visibility where project_stage_id='${sid}'`), 't')
  assert.equal(sql(`select count(*) from (select id from public.worker_links union all select id from public.client_links) links where id=any(string_to_array('${oldLinks}',',')::uuid[])`), '0')
  assert.equal(sql(`select count(*) from public.worker_links where project_id='${pid}' and expires_at-created_at=interval '30 days'`), '1')
  assert.equal(sql(`select count(*) from public.client_links where project_id='${pid}' and expires_at-created_at=interval '30 days'`), '1')
  assert.equal(sql(`select trial_ends_at=public.trial_end_tallinn(now()) and to_char(trial_ends_at at time zone 'Europe/Tallinn','HH24:MI')='23:59' from public.companies where id='${company}'`), 't')
  await good(admin.storage.from('project-photos').download(path), 'published demo bytes preserved')
  console.log(`PASS: ${locale} reseed preserves published data/password, removes old links, issues 30-day links and Tallinn trial`)
}

assert.ok(spoofRejected, 'MIME spoof must be rejected; direct Storage bypasses application validation')
console.log('R4 local end-to-end: PASS')
