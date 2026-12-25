// Disposable Supabase only. Credentials and generated seed result grids stay in memory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const config = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }))
for (const key of ['API_URL', 'DB_URL']) {
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config[key]).hostname), 'Only loopback Supabase is allowed')
}
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(config.API_URL, config.SERVICE_ROLE_KEY, options)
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
insert into public.profiles(id,company_id,role) values ('${owner.id}','${a}','gc'),('${other.id}','${b}','gc');
insert into public.projects(id,company_id,name) values ('${pa}','${a}','Local A'),('${pb}','${b}','Local B');
insert into public.project_stages(id,project_id,custom_name,progress_percent) values ('${stage}','${pa}','Stage',80);`)
const token = randomBytes(32).toString('hex')
const link = await good(admin.rpc('create_worker_link', { p_project_id: pa, p_created_by: owner.id, p_display_name: 'Local worker',
  p_token_hash: createHash('sha256').update(token).digest('hex'), p_expires_at: new Date(Date.now() + 30 * 86400000).toISOString() }), 'worker link')
const jpeg = readFileSync('supabase/seed/photos/1.jpg')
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
const spoofPath = `${pa}/spoof.jpg`
const spoof = await owner.client.storage.from('project-photos').upload(spoofPath, Buffer.from('<html>not an image</html>'), { contentType: 'image/jpeg' })
// Keep testing deletion even when this probe exposes a bug; fail at the end.
const spoofRejected = !!spoof.error
console.log(spoofRejected ? 'PASS: direct MIME spoof rejected' : 'FAIL: direct Storage accepted HTML bytes declared as image/jpeg')

console.log('R4 local: actual deletion CLI, including bytes, Auth and retry')
sql(`update public.projects set status='paused' where id='${pa}';`)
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

assert.ok(spoofRejected, 'MIME spoof must be rejected; direct Storage bypasses application validation')
console.log('R4 local end-to-end: PASS')
