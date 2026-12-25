// CI fixture preparation only; never accepts a hosted database URL or prints seed credentials.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const config = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: 'pipe' }))
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config.DB_URL).hostname), 'Only loopback database allowed')
function execute(input) {
  try {
    execFileSync('psql', [config.DB_URL, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: 'pipe' })
  } catch { throw new Error('Production-like local fixture preparation failed; seed output is intentionally withheld') }
}
execute('alter table public.profiles alter column full_name set not null;')
console.log('Production-like schema: profiles.full_name NOT NULL')
for (const locale of ['ru', 'et', 'en']) {
  execute(readFileSync(`supabase/seed/demo_${locale}.sql`, 'utf8'))
  console.log(`Production-like data: ${locale} demo seeded; credential result captured and discarded`)
}
// Existing published stages must be included in the reseed helper's expected result.
// Paused/expired demos also prove that fixture preparation does not assume writable firms.
execute(`insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible)
  select ps.project_id,ps.id,true,true from public.project_stages ps
  join public.projects p on p.id=ps.project_id join public.stage_templates st on st.id=ps.stage_template_id
  where p.company_id in ('a1500000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000003')
    and st.sort_order=1 on conflict(project_id,project_stage_id) do update set visible=true,photos_visible=true;
  update public.projects set status='paused' where company_id='a1500000-0000-4000-8000-000000000003';
  update public.companies set payment_status='canceled',trial_ends_at=now()-interval '1 day'
    where id='a1500000-0000-4000-8000-000000000003';`)
console.log('Production-like fixtures ready: existing Auth users, published demos and an expired/paused demo')
