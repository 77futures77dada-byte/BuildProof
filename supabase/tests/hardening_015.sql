begin;
-- Run fixture writes as postgres. The foreman assertion calls only the scoped
-- queue RPC and never queries storage.objects. This test performs no Storage DELETE.
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(19);

insert into public.companies(id,name,trial_ends_at,payment_status) values
 ('90000000-0000-4000-8000-000000000001','015 Firm A',now()+interval '30 days','trial'),
 ('90000000-0000-4000-8000-000000000002','015 Firm B',now()+interval '30 days','trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('91000000-0000-4000-8000-000000000001','authenticated','authenticated','owner@hardening015.test','',now(),'{}','{}',now(),now()),
 ('91000000-0000-4000-8000-000000000002','authenticated','authenticated','foreman@hardening015.test','',now(),'{}','{}',now(),now()),
 ('91000000-0000-4000-8000-000000000003','authenticated','authenticated','owner@other015.test','',now(),'{}','{}',now(),now());
insert into public.profiles(id,company_id,full_name,role) values
 ('91000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','Owner A','gc'),
 ('91000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','Foreman A','foreman'),
 ('91000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000002','Owner B','gc');
insert into public.projects(id,company_id,name,status) values
 ('92000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','015 Project A','active'),
 ('92000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000002','015 Project B','active'),
 ('92000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000001','015 Paused','active'),
 ('92000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000001','015 Completed','active'),
 ('92000000-0000-4000-8000-000000000005','90000000-0000-4000-8000-000000000002','015 Read Only','active');
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select '93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',id,50 from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select '93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001',id,100 from public.stage_templates where sort_order=2;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000005','92000000-0000-4000-8000-000000000004',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000006','92000000-0000-4000-8000-000000000005',id from public.stage_templates where sort_order=1;
update public.project_stages set weight=1 where id='93000000-0000-4000-8000-000000000001';
update public.project_stages set weight=3 where id='93000000-0000-4000-8000-000000000002';
insert into public.project_access(project_id,user_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002');
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('94000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Worker Old Link',encode(digest('worker-015-old','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','Worker New Link',encode(digest('worker-015-new','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002','Other Project Link',encode(digest('worker-015-other','sha256'),'hex'),'91000000-0000-4000-8000-000000000003',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000005','Read Only Link',encode(digest('worker-015-readonly','sha256'),'hex'),'91000000-0000-4000-8000-000000000003',now()+interval '10 days');
insert into public.client_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Client 015',encode(digest('client-015-token','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible,updated_by) values
 ('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',true,false,'91000000-0000-4000-8000-000000000001');
insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,
  claimed_percent,previous_confirmed_percent,status,confirmed_percent,reviewed_by,reviewed_at,client_request_id)
values
 ('96000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',0,50,50,0,'confirmed',50,'91000000-0000-4000-8000-000000000001',now()-interval '1 hour',null),
 ('96000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,100,100,50,'confirmed',100,'91000000-0000-4000-8000-000000000001',now()-interval '30 minutes',null),
 ('96000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,60,60,50,'pending',50,null,null,null),
 ('96000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,55,55,50,'accepted',55,null,null,
  '97000000-0000-4000-8000-000000000001'),
 ('96000000-0000-4000-8000-000000000005','93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002',null,'94000000-0000-4000-8000-000000000003',0,10,10,0,'pending',0,null,null,null);
insert into public.worker_report_upload_reservations(worker_link_id,client_request_id,report_id)
 values('94000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000004');

-- Restrict lifecycle states only after all dependent fixture rows exist.
update public.companies set trial_ends_at=now()-interval '1 day' where id='90000000-0000-4000-8000-000000000002';
update public.projects set status='paused' where id='92000000-0000-4000-8000-000000000003';
update public.projects set status='completed' where id='92000000-0000-4000-8000-000000000004';

select is((select count(*) from public.project_stages where project_id='92000000-0000-4000-8000-000000000001' and weight=1),1::bigint,
  'pre-existing project stages receive default weight one');
select is((select round(sum(weight::numeric*progress_percent)/sum(weight::numeric))::integer
  from public.project_stages where project_id='92000000-0000-4000-8000-000000000001'),88,
  'weighted readiness fixture is 88 percent across visible and hidden stages');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions,storage',true);
select is((public.client_project_view('client-015-token',null,null)->>'overall_confirmed_percent')::integer,50,
  'client RPC excludes hidden stages from confirmed aggregate');
select is((public.client_project_view('client-015-token',null,null)->>'last_confirmed_at')::timestamptz,
  (select max(sr.created_at) from public.stage_reports sr join public.project_stage_client_visibility vis on vis.project_stage_id=sr.project_stage_id and vis.visible where sr.project_id='92000000-0000-4000-8000-000000000001' and sr.status='confirmed'),
  'client RPC returns newest visible confirmed report timestamp');
select is(jsonb_array_length(public.client_project_view('client-015-token',null,null)->'stages'),1,
  'hidden stage does not appear in client detail output');
select is((public.worker_link_stages('worker-015-readonly')->>'company_read_only')::boolean,true,
  'worker stages mark read-only firm before photo capture');
select is((public.worker_link_stages('worker-015-old')->>'company_read_only')::boolean,false,
  'writable firm is reported as not read-only');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","email":"foreman@hardening015.test","role":"authenticated"}',true);
select is((select worker_display_name from public.pending_report_queue() where report_id='96000000-0000-4000-8000-000000000003'),
  'Worker Old Link','pending review row includes link display name and no token');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);

select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000005','91000000-0000-4000-8000-000000000003','Name',repeat('a',64),now()+interval '1 day')$$,
  'P0001','company_read_only','worker-link create rejects a read-only firm');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000005','91000000-0000-4000-8000-000000000003','Name',repeat('b',64),now()+interval '1 day')$$,
  'P0001','company_read_only','client-link create rejects a read-only firm');
select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000001','Name',repeat('c',64),now()+interval '1 day')$$,
  'P0001','project_paused','worker-link create rejects a paused project');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000001','Name',repeat('d',64),now()+interval '1 day')$$,
  'P0001','project_paused','client-link create rejects a paused project');
select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000001','Name',repeat('e',64),now()+interval '1 day')$$,
  'P0001','project_completed','worker-link create rejects a completed project');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000001','Name',repeat('f',64),now()+interval '1 day')$$,
  'P0001','project_completed','client-link create rejects a completed project');
select is((public.reserve_worker_link_report_upload('worker-015-new','97000000-0000-4000-8000-000000000001')->>'report_id')::uuid,
  '96000000-0000-4000-8000-000000000004','replacement link reservation returns same-project report');
select is((public.submit_worker_link_report('worker-015-new',null,null,null,null,array[]::text[],null,
  '97000000-0000-4000-8000-000000000001',null)->>'duplicate_request')::boolean,true,
  'replacement link submission returns duplicate_request before creating a second report');
select throws_ok($$select public.reserve_worker_link_report_upload('worker-015-other','97000000-0000-4000-8000-000000000001')$$,
  'P0001','client_request_id_conflict','global request ID reused on another project returns a safe explicit conflict');
select throws_ok($$select public.submit_worker_link_report('worker-015-other',null,null,null,null,array[]::text[],null,
  '97000000-0000-4000-8000-000000000001',null)$$,
  'P0001','client_request_id_conflict','report RPC never returns a report from another project');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","email":"foreman@hardening015.test","role":"authenticated"}',true);
select is((select count(*) from public.pending_report_queue()),1::bigint,
  'foreman queue is limited to assigned project and does not query foreign Storage');
reset role;

select * from finish();
rollback;
