begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
-- Exercise RLS with SQL DELETE; bypass only Storage's API-only transport guard.
set local storage.allow_delete_query='true';
select plan(40);

insert into public.companies(id,name,trial_ends_at,payment_status) values
 ('14000000-0000-4000-8000-000000000001','014 firm',now()+interval '30 days','trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('14100000-0000-4000-8000-000000000001','authenticated','authenticated','owner@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000002','authenticated','authenticated','foreman@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000003','authenticated','authenticated','worker@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000004','authenticated','authenticated','client@hardening.test','',now(),'{}','{}',now(),now());
-- Quarantined pre-016 row: bypass only during postgres fixture creation.
alter table public.profiles disable trigger profiles_reject_client_role;
insert into public.profiles(id,company_id,full_name,role) values
 ('14100000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','Owner 014','gc'),
 ('14100000-0000-4000-8000-000000000002','14000000-0000-4000-8000-000000000001','Foreman 014','foreman'),
 ('14100000-0000-4000-8000-000000000003','14000000-0000-4000-8000-000000000001','Worker 014','worker'),
 ('14100000-0000-4000-8000-000000000004','14000000-0000-4000-8000-000000000001','Client 014','client');
alter table public.profiles enable trigger profiles_reject_client_role;
insert into public.projects(id,company_id,name,status) values
 ('14200000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','014 Project One','active'),
 ('14200000-0000-4000-8000-000000000002','14000000-0000-4000-8000-000000000001','014 Project Two','active'),
 ('14200000-0000-4000-8000-000000000003','14000000-0000-4000-8000-000000000001','014 Paused Project','paused');
insert into public.project_access(project_id,user_id) values
 ('14200000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000002'),
 ('14200000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000003');
insert into public.project_stages(id,project_id,stage_template_id)
 select '14300000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000001',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',id from public.stage_templates where sort_order=1;
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('14400000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000001','Worker 014',encode(digest('worker-014-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('14400000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002','Worker 014 Two',encode(digest('worker-014-two-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into public.client_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('14500000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000002','Client 014',encode(digest('client-014-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into storage.buckets(id,name,public) values('project-photos','project-photos',false) on conflict(id) do nothing;
insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/second.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/worker-links/14400000-0000-4000-8000-000000000002/completed.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/review/evidence.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/orphan.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000001/orphan.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/visible/local.jpg','{"size":100}'),
 ('project-photos','14200000-0000-4000-8000-000000000001/legacy/foreign.jpg','{"size":100}');

select is((select count(*) from information_schema.columns where table_schema='public' and table_name='stage_reports'
  and column_name='content_hash'),1::bigint,'stage_reports exposes content_hash');
select is((select count(*) from information_schema.columns where table_schema='public' and table_name='stage_reports'
  and column_name='phash'),0::bigint,'legacy phash column is removed');
select is((select position('pg_advisory_xact_lock' in pg_get_functiondef('public.create_worker_link(uuid,uuid,text,text,timestamptz)'::regprocedure))
  < position('count(*)' in pg_get_functiondef('public.create_worker_link(uuid,uuid,text,text,timestamptz)'::regprocedure))),true,
  'worker link cap is serialized before count');
select is((select position('pg_advisory_xact_lock' in pg_get_functiondef('public.create_client_link(uuid,uuid,text,text,timestamptz)'::regprocedure))
  < position('count(*)' in pg_get_functiondef('public.create_client_link(uuid,uuid,text,text,timestamptz)'::regprocedure))),true,
  'client link cap is serialized before count');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions,storage',true);
select is((public.company_storage_usage('14000000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000001')->>'max_bytes')::bigint,
  53687091200::bigint,'storage report uses the enforced 50 GiB limit');
select is((public.company_storage_usage('14000000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000001')->>'active_projects')::integer,
  3,'storage report counts paused objects with every non-completed project');

select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000001')->>'reserved')::boolean,
  true,'first worker report request reserves upload');
select is(public.submit_worker_link_report('worker-014-token','14300000-0000-4000-8000-000000000001',25,now(),now(),
  array['14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg'],repeat('a',64),
  '14600000-0000-4000-8000-000000000001',null)->>'status','accepted','a first 25 point report is accepted');
select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000002')->>'reserved')::boolean,
  true,'second worker report request reserves upload');
select set_config('qa014.pending_report',(public.submit_worker_link_report('worker-014-token','14300000-0000-4000-8000-000000000001',50,now(),now(),
    array['14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/second.jpg'],repeat('b',64),
    '14600000-0000-4000-8000-000000000002',null))::text,true);
select is(
  (current_setting('qa014.pending_report')::jsonb->>'status'='pending'
   and (select progress_percent from public.project_stages where id='14300000-0000-4000-8000-000000000001')=25
   and (select count(*)=0 from public.stage_history where report_id=(select id from public.stage_reports where client_request_id='14600000-0000-4000-8000-000000000002'))),
  true,'unconfirmed 25 point steps accumulate from confirmed baseline and pending reports add no history');
select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000002')->>'duplicate_request')::boolean,
  true,'retry with the same request ID returns the existing report and retained photos');
select is((select length(content_hash)=64 from public.stage_reports where client_request_id='14600000-0000-4000-8000-000000000001'),
  true,'content_hash contains a full SHA-256 digest');
select is((public.worker_link_reports('worker-014-token')->0 ? 'review_note')
  and (public.worker_link_reports('worker-014-token')->0->>'review_note' is null),true,
  'worker reports include a review_note field');
select is((public.worker_link_stages('worker-014-two-token')->>'project_name'='014 Project Two')
  and public.worker_link_stages('worker-014-two-token')->>'project_status'='active'
  and (public.worker_link_stages('worker-014-two-token')->>'expires_at')::timestamptz is not null,
  true,'worker stage response includes project name/status and link expiry');

insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,old_percent,new_percent,claimed_percent,
  previous_confirmed_percent,status,confirmed_percent,comment,created_at)
values
 ('14700000-0000-4000-8000-000000000001','14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',
   '14100000-0000-4000-8000-000000000003',0,50,50,0,'pending',0,'old pending',now()-interval '2 hours'),
 ('14700000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',
   '14100000-0000-4000-8000-000000000003',60,70,70,60,'accepted',70,'small report',now()-interval '1 hour');
update public.project_stages set progress_percent=60 where id='14300000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims','{"role":"service_role"}',true);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000002","email":"foreman@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.review_stage_reports(array['14700000-0000-4000-8000-000000000002']::uuid[])$$,
  'P0001','report_not_reviewable','foreman cannot batch-confirm an unassigned same-company report');
select throws_ok($$select public.review_stage_report('14700000-0000-4000-8000-000000000001',true,null)$$,
  'P0001','report_not_found','foreman cannot individually review an unassigned same-company report');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select is(public.review_stage_reports(array['14700000-0000-4000-8000-000000000002']::uuid[]),1,
  'GC retains firm-wide batch review');
select is(public.review_stage_report('14700000-0000-4000-8000-000000000001',true,null),'confirmed',
  'older pending report can be confirmed');
select is((select progress_percent=60 from public.project_stages where id='14300000-0000-4000-8000-000000000002')
  and (select review_note='confirmed_without_stage_rollback' from public.stage_reports where id='14700000-0000-4000-8000-000000000001'),
  true,'confirming an older lower report keeps stage progress and records a note');
select is((select confirmed_percent=60 from public.stage_reports where id='14700000-0000-4000-8000-000000000001'),
  true,'stale confirmation preserves the confirmed baseline for future threshold checks');
select lives_ok($$select public.owner_mark_stage_progress('14300000-0000-4000-8000-000000000002',75)$$,
  'GC can mark stage progress through confirmed report path');
select is((select status='confirmed' and reporter_id='14100000-0000-4000-8000-000000000001'::uuid
  and reviewed_by='14100000-0000-4000-8000-000000000001'::uuid
  from public.stage_reports where project_stage_id='14300000-0000-4000-8000-000000000002'
   and reporter_id='14100000-0000-4000-8000-000000000001' and new_percent=75),true,'owner mark creates a confirmed report authored/reviewed by GC');
reset role;
set local role service_role;
update public.stage_reports set status='pending' where id=(select id from public.stage_reports
  where project_stage_id='14300000-0000-4000-8000-000000000002' and reporter_id='14100000-0000-4000-8000-000000000001'
  order by created_at desc,id desc limit 1);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.review_stage_report((select id from public.stage_reports
  where project_stage_id='14300000-0000-4000-8000-000000000002' and reporter_id='14100000-0000-4000-8000-000000000001'
  order by created_at desc,id desc limit 1),true,null)$$,
  'P0001','self_review_forbidden','GC cannot review a report they authored');
select lives_ok($$select public.update_stage_progress('14300000-0000-4000-8000-000000000002',80)$$,
  'legacy update_stage_progress remains available through the same confirmed-report path');

reset role;
select set_config('request.jwt.claims','{}',true);
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible,updated_by)
 values('14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',true,true,'14100000-0000-4000-8000-000000000001');
-- Simulate legacy corrupt metadata as postgres, never as an app user.
alter table public.photos disable trigger photo_project_path_guard;
insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
select '14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',
       '14200000-0000-4000-8000-000000000002/visible/local.jpg','14100000-0000-4000-8000-000000000001',r.id
from public.stage_reports r where r.project_stage_id='14300000-0000-4000-8000-000000000002'
and r.reporter_id='14100000-0000-4000-8000-000000000001' and r.new_percent=80;
insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
select '14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',
       '14200000-0000-4000-8000-000000000001/legacy/foreign.jpg','14100000-0000-4000-8000-000000000001',r.id
from public.stage_reports r where r.project_stage_id='14300000-0000-4000-8000-000000000002'
and r.reporter_id='14100000-0000-4000-8000-000000000001' and r.new_percent=80;
alter table public.photos enable trigger photo_project_path_guard;
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is((select array_agg(photo->>'path') from jsonb_array_elements(
  public.client_project_view('client-014-token',null,null)->'stages'->0->'photos') photo),
  array['14200000-0000-4000-8000-000000000002/visible/local.jpg'],
  'client view excludes legacy photo paths outside the project prefix');

reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg'),1::bigint,
  'GC cannot delete a photo referenced by a report');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000002","email":"foreman@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg';
reset role;
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg'),1::bigint,
  'foreman without project access cannot delete even an unreferenced object');
set local role authenticated;
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg';
reset role;
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg'),1::bigint,
  'foreman with project access still cannot delete photos');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg'),0::bigint,
  'GC with access can delete an unreferenced photo');
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg'),0::bigint,
  'GC with access can delete an unreferenced photo on an assigned object');

select throws_ok($$update public.projects set status='completed' where id='14200000-0000-4000-8000-000000000002'$$,
  'P0001','project_completion_rpc_only','authenticated cannot complete project with direct UPDATE');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.reserve_worker_link_report_upload('worker-014-two-token','14800000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select is(public.complete_project('14200000-0000-4000-8000-000000000002'),true,'GC can complete own project through RPC');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000002',90,null,array[]::text[])$$,
  'P0001','project_completed','account report submission is rejected for completed project');
select throws_ok($$select public.update_stage_progress('14300000-0000-4000-8000-000000000002',90)$$,
  'P0001','project_completed','confirmed progress updates are rejected for completed project');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select throws_ok($$select public.reserve_worker_link_report_upload('worker-014-two-token','14800000-0000-4000-8000-000000000001')$$,
  'P0001','project_completed','worker link upload reservation is rejected for completed project');
select throws_ok($$select public.submit_worker_link_report('worker-014-two-token','14300000-0000-4000-8000-000000000002',80,now(),now(),
  array['14200000-0000-4000-8000-000000000002/worker-links/14400000-0000-4000-8000-000000000002/completed.jpg'],repeat('c',64),
  '14800000-0000-4000-8000-000000000002',null)$$,
  'P0001','project_completed','worker report RPC rejects a completed project even with a pre-existing reservation');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000001/a.jpg','14200000-0000-4000-8000-000000000001/b.jpg',
        '14200000-0000-4000-8000-000000000001/c.jpg','14200000-0000-4000-8000-000000000001/d.jpg',
        '14200000-0000-4000-8000-000000000001/e.jpg','14200000-0000-4000-8000-000000000001/f.jpg'])$$,
  'P0001','invalid_photo_count','direct account report rejects more than five photo paths');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000002/foreign.jpg'])$$,
  'P0001','invalid_photo_path','direct account report rejects a storage path from another project');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000001/not-uploaded.jpg'])$$,
  'P0001','photo_object_not_found','direct account report rejects a path with no uploaded storage object');
select is(public.resume_project('14200000-0000-4000-8000-000000000002'),true,'GC can explicitly resume a completed project');

select * from finish();
rollback;
