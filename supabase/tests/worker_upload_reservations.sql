begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(11);

insert into public.companies(id,name,trial_ends_at,payment_status) values ('71000000-0000-4000-8000-000000000001','Upload reservation tenant',now()+interval '30 days','trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('72000000-0000-4000-8000-000000000001','authenticated','authenticated','owner@upload.test','',now(),'{}','{}',now(),now());
insert into public.profiles(id,company_id,full_name,role) values
 ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','Owner','gc');
insert into public.projects(id,company_id,name) values
 ('73000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','Upload project');
insert into public.project_stages(id,project_id,stage_template_id)
 select '74000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001',id
 from public.stage_templates where sort_order=1;
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('75000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','Worker',encode(digest('upload-good-token','sha256'),'hex'),
  '72000000-0000-4000-8000-000000000001',now()+interval '1 day'),
 ('75000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001','Rate worker',encode(digest('upload-rate-token','sha256'),'hex'),
  '72000000-0000-4000-8000-000000000001',now()+interval '1 day');

insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','73000000-0000-4000-8000-000000000001/worker-links/75000000-0000-4000-8000-000000000001/a.jpg','{"size":100}'::jsonb);

select is(has_function_privilege('anon','public.reserve_worker_link_report_upload(text,uuid)','EXECUTE'),false,
  'anonymous callers cannot reserve worker report uploads');
select is(has_table_privilege('authenticated','public.worker_report_upload_reservations','SELECT'),false,
  'authenticated users cannot read upload reservations');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions',true);
select throws_ok($$select public.submit_worker_link_report('upload-good-token','74000000-0000-4000-8000-000000000001',5,now(),now(),
  array['73000000-0000-4000-8000-000000000001/worker-links/75000000-0000-4000-8000-000000000001/a.jpg'],null,
  '76000000-0000-4000-8000-000000000001',null)$$,
  'P0001','worker_link_upload_not_reserved','report RPC cannot be used without reserving the upload slot');
select is((public.reserve_worker_link_report_upload('upload-good-token','76000000-0000-4000-8000-000000000001')->>'reserved')::boolean,
  true,'valid link reserves a report slot');
select throws_ok($$select public.reserve_worker_link_report_upload('upload-good-token','76000000-0000-4000-8000-000000000001')$$,
  'P0001','worker_link_upload_in_progress','same in-flight request cannot reserve another upload');
select is(public.cancel_worker_link_report_upload('upload-good-token','76000000-0000-4000-8000-000000000001'),true,
  'failed upload can cancel its slot for a retry');
select is((public.reserve_worker_link_report_upload('upload-good-token','76000000-0000-4000-8000-000000000001')->>'reserved')::boolean,
  true,'cancelled request can reserve again');
select is((public.submit_worker_link_report('upload-good-token','74000000-0000-4000-8000-000000000001',5,now(),now(),
  array['73000000-0000-4000-8000-000000000001/worker-links/75000000-0000-4000-8000-000000000001/a.jpg'],null,
  '76000000-0000-4000-8000-000000000001',null)->>'duplicate_request')::boolean,false,
  'reserved report is submitted once');
select is((select report_id from public.worker_report_upload_reservations where client_request_id='76000000-0000-4000-8000-000000000001'),
  (select id from public.stage_reports where client_request_id='76000000-0000-4000-8000-000000000001'),
  'successful report completes the reserved slot');
select is((public.reserve_worker_link_report_upload('upload-good-token','76000000-0000-4000-8000-000000000001')->>'duplicate_request')::boolean,
  true,'completed idempotency key returns its report without another upload reservation');
do $$
declare i integer;
begin
  for i in 1..10 loop
    perform public.reserve_worker_link_report_upload('upload-rate-token',
      ('77000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid);
  end loop;
end $$;
select throws_ok($$select public.reserve_worker_link_report_upload('upload-rate-token','78000000-0000-4000-8000-000000000011')$$,
  'P0001','worker_link_rate_limit','the eleventh in-flight request is rejected before photo upload');

select * from finish();
rollback;
