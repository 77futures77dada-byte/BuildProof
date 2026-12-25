begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(23);

insert into public.companies(id,name,trial_ends_at,payment_status) values
 ('81000000-0000-4000-8000-000000000001','Billing A',public.trial_end_tallinn(now()),'trial'),
 ('81000000-0000-4000-8000-000000000002','Billing B',public.trial_end_tallinn(now()),'trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('82000000-0000-4000-8000-000000000001','authenticated','authenticated','owner-a@billing.test','',now(),'{}','{}',now(),now()),
 ('82000000-0000-4000-8000-000000000002','authenticated','authenticated','owner-b@billing.test','',now(),'{}','{}',now(),now()),
 ('82000000-0000-4000-8000-000000000003','authenticated','authenticated','worker-a@billing.test','',now(),'{}','{}',now(),now()),
 ('82000000-0000-4000-8000-000000000004','authenticated','authenticated','client-a@billing.test','',now(),'{}','{}',now(),now());
-- Quarantined pre-016 row: bypass only during postgres fixture creation.
alter table public.profiles disable trigger profiles_reject_client_role;
insert into public.profiles(id,company_id,full_name,role) values
 ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','Owner A','gc'),
 ('82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000002','Owner B','gc'),
 ('82000000-0000-4000-8000-000000000003','81000000-0000-4000-8000-000000000001','Worker A','worker'),
 ('82000000-0000-4000-8000-000000000004','81000000-0000-4000-8000-000000000001','Client A','client');
alter table public.profiles enable trigger profiles_reject_client_role;
insert into public.projects(id,company_id,name) values
 ('83000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','Billing one'),
 ('83000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000001','Billing two'),
 ('83000000-0000-4000-8000-000000000003','81000000-0000-4000-8000-000000000001','Billing three'),
 ('83000000-0000-4000-8000-000000000004','81000000-0000-4000-8000-000000000001','Billing four');
insert into public.projects(id,company_id,name) values
 ('83000000-0000-4000-8000-000000000005','81000000-0000-4000-8000-000000000002','Foreign firm project');
insert into public.project_access(project_id,user_id) values
 ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000004');
insert into public.project_stages(id,project_id,stage_template_id)
 select '84000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001',id
 from public.stage_templates where sort_order=1;
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('85000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','Worker A',
  encode(digest('billing-worker-token','sha256'),'hex'),'82000000-0000-4000-8000-000000000001',now()+interval '1 day');
insert into public.client_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('85000000-0000-4000-8000-000000000002','83000000-0000-4000-8000-000000000001','Client A',
  encode(digest('billing-client-token','sha256'),'hex'),'82000000-0000-4000-8000-000000000001',now()+interval '1 day');
update public.project_billing_periods set started_at=timestamp '2026-12-01 00:00:00' at time zone 'Europe/Tallinn'
 where project_id in ('83000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000002',
  '83000000-0000-4000-8000-000000000003','83000000-0000-4000-8000-000000000004');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","email":"owner-a@billing.test","role":"authenticated"}',true);
select set_config('search_path','public,extensions',true);
select is(public.billing_account_status()->>'status','trial','firm starts in trial');
select is((public.billing_account_status()->>'days_remaining')::integer,30,'trial starts with 30 days remaining');
select lives_ok($$select public.submit_stage_report('84000000-0000-4000-8000-000000000001',10,'day 30 write',array[]::text[])$$,
  'a report is writable before trial expiry');
select throws_ok($$insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by)
 values('83000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001',
 '83000000-0000-4000-8000-000000000005/private/foreign.jpg','82000000-0000-4000-8000-000000000001')$$,
 'P0001','photo_project_path_mismatch','photo row cannot point to another project storage path');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000004","email":"client-a@billing.test","role":"authenticated"}',true);
select throws_ok($$insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by)
 values('83000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001',
 '83000000-0000-4000-8000-000000000001/client-upload.jpg','82000000-0000-4000-8000-000000000004')$$,
 '42501',null,'client with project access cannot add a photo row');
select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','83000000-0000-4000-8000-000000000001/client-upload.jpg','{"size":10}'::jsonb)$$,
 '42501',null,'client with project access cannot upload photo data');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions',true);
update public.stage_reports set reporter_id='82000000-0000-4000-8000-000000000003',status='confirmed',
  confirmed_percent=10,reviewed_by='82000000-0000-4000-8000-000000000001',reviewed_at=now()
where project_id='83000000-0000-4000-8000-000000000001';
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible,updated_by)
 values('83000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001',true,false,
   '82000000-0000-4000-8000-000000000001');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","email":"owner-a@billing.test","role":"authenticated"}',true);
select is((public.billing_projects()->'active'->>0 is not null),true,'owner receives active project list');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions',true);
select is((public._billing_month_total('81000000-0000-4000-8000-000000000001','2026-12-31')->>'amount')::numeric,99::numeric,
  'four full-month active objects are capped at 99 euros');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","email":"owner-a@billing.test","role":"authenticated"}',true);
select is(public.pause_project('83000000-0000-4000-8000-000000000004'),true,'owner can pause an active object');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions',true);
update public.project_billing_periods set ended_at=timestamp '2026-12-02 00:00:00' at time zone 'Europe/Tallinn'
 where project_id='83000000-0000-4000-8000-000000000004' and ended_at is not null;
select is((select (o->>'active_days')::integer from jsonb_array_elements(
  public._billing_month_total('81000000-0000-4000-8000-000000000001','2026-12-31')->'objects') o
  where o->>'project_id'='83000000-0000-4000-8000-000000000004'),1,
  'paused object is billed only for the calendar day it was active');
select is((public._billing_month_total('81000000-0000-4000-8000-000000000001','2026-12-31')->>'amount')::numeric,87.39,
  'paused days do not accrue billing; December has 31 calendar days');
insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','83000000-0000-4000-8000-000000000001/storage-limit/at-limit.bin','{"size":53687091200}'::jsonb);
select is(public.company_storage_used('81000000-0000-4000-8000-000000000001'),53687091200::bigint,
  'firm storage usage is counted across its objects');
select throws_ok($$insert into storage.objects(bucket_id,name,metadata) values
  ('project-photos','83000000-0000-4000-8000-000000000001/storage-limit/over.bin','{"size":1}'::jsonb)$$,
  'P0001','storage_limit_exceeded','upload beyond 50 GiB is rejected by the database');
insert into public.projects(id,company_id,name)
 select ('83100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'81000000-0000-4000-8000-000000000001','Billing extra '||i
 from generate_series(5,10) i;
select throws_ok($$insert into public.projects(company_id,name) values ('81000000-0000-4000-8000-000000000001','Eleventh active')$$,
  'P0001','active_project_limit','firm cannot create an eleventh active or paused object');
update public.companies set trial_ends_at=now()-interval '1 second' where id='81000000-0000-4000-8000-000000000001';
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","email":"owner-a@billing.test","role":"authenticated"}',true);
select is(public.billing_account_status()->>'status','read_only','firm is read-only after trial expiry');
select throws_ok($$select public.submit_stage_report('84000000-0000-4000-8000-000000000001',20,'day 31 write',array[]::text[])$$,
  'P0001','company_read_only','new report is blocked on day 31');
select is((select count(*) from public.stage_reports where project_id='83000000-0000-4000-8000-000000000001'),1::bigint,
  'read access to existing reports remains after trial expiry');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select throws_ok($$select public.reserve_worker_link_report_upload('billing-worker-token','86000000-0000-4000-8000-000000000001')$$,
  'P0001','company_read_only','worker-link report is rejected before upload after trial expiry');
select is(public.export_company_data('81000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001')->'company'->>'name',
  'Billing A','owner can export its data after trial expiry');
select is((public.worker_link_stages('billing-worker-token') is not null),true,
  'worker link retains read access after trial expiry');
select is((jsonb_array_length(public.client_project_view('billing-client-token',null,null)->'stages')=1),true,
  'client link retains confirmed, visible read access after trial expiry');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","email":"owner-b@billing.test","role":"authenticated"}',true);
select is(public.billing_projects()->'active',jsonb_build_array(jsonb_build_object(
 'project_id','83000000-0000-4000-8000-000000000005','name','Foreign firm project','status','active')),
 'owner sees exactly their own active object and no foreign objects');
select throws_ok($$select public.pause_project('83000000-0000-4000-8000-000000000001')$$,
  'P0001','project_not_found','foreign object cannot be paused');
select * from finish();
rollback;
