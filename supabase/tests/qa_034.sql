begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(13);
insert into public.companies(id,name,trial_ends_at) values
 ('a1500000-0000-4000-8000-000000000003','Demo EN',public.trial_end_tallinn(now())) on conflict (id) do nothing;
-- Existing demo firms may be expired or paused. These fixture changes all roll back.
update public.companies set payment_status='active' where id='a1500000-0000-4000-8000-000000000003';
update public.projects set status='active' where company_id='a1500000-0000-4000-8000-000000000003' and status='paused';
insert into auth.users(id,email,encrypted_password) values
 ('e3400000-0000-4000-8000-000000000001',
  case when exists(select 1 from auth.users where lower(email)='demo-en@demo.buildproof.test')
    then 'qa034-fixture@demo.buildproof.test' else 'demo-en@demo.buildproof.test' end,'unchanged-sentinel');
insert into public.profiles(id,company_id,role,full_name) values
 ('e3400000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000003','gc','QA demo owner');
insert into public.projects(id,company_id,name) values
 ('e3400000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000003','Demo project');
insert into public.project_stages(id,project_id,custom_name,progress_percent) values
 ('e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000002','Published',60),
 ('e3400000-0000-4000-8000-000000000004','e3400000-0000-4000-8000-000000000002','Hidden',40);
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003',true,true);
insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at,revoked_at) values
 ('e3400000-0000-4000-8000-000000000005','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','QA r3 revoked',repeat('a',64),now()+interval '1 day',now()),
 ('e3400000-0000-4000-8000-000000000006','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','Active',repeat('b',64),now()+interval '1 day',null);
insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at,revoked_at) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000001','QA r3 revoked',repeat('c',64),now()+interval '1 day',now());
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,status,confirmed_percent) values
 ('e3400000-0000-4000-8000-000000000007','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000006',0,60,'confirmed',60),
 ('e3400000-0000-4000-8000-000000000008','e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000004','e3400000-0000-4000-8000-000000000006',0,40,'confirmed',40);
insert into public.photos(project_id,project_stage_id,report_id,storage_path) values
 ('e3400000-0000-4000-8000-000000000002','e3400000-0000-4000-8000-000000000003','e3400000-0000-4000-8000-000000000007','e3400000-0000-4000-8000-000000000002/real.jpg');
insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','e3400000-0000-4000-8000-000000000002/real.jpg','{"size":12,"mimetype":"image/jpeg"}');
create temp table qa034_visible_before on commit drop as
  select array_agg(v.project_stage_id order by v.project_stage_id) ids
  from public.project_stage_client_visibility v join public.projects p on p.id=v.project_id
  where p.company_id='a1500000-0000-4000-8000-000000000003' and v.visible;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select throws_ok($$select public.prepare_demo_reseed('e3400000-0000-4000-8000-000000000099')$$,'P0001','not_demo_company','real firms cannot be reseeded');
select is(array(select unnest(public.prepare_demo_reseed('a1500000-0000-4000-8000-000000000003')) order by 1),
  (select ids from pg_temp.qa034_visible_before),'all existing and fixture published stage IDs returned');
select is((select count(*) from public.worker_links where project_id='e3400000-0000-4000-8000-000000000002'),0::bigint,'all active and revoked worker links removed');
select is((select count(*) from public.client_links where project_id='e3400000-0000-4000-8000-000000000002'),0::bigint,'revoked client links removed');
select is((select count(*) from public.stage_reports where id='e3400000-0000-4000-8000-000000000007'),1::bigint,'published report retained');
select is((select count(*) from public.stage_reports where id='e3400000-0000-4000-8000-000000000008'),0::bigint,'hidden generated report cleared');
select is((select count(*) from public.photos where report_id='e3400000-0000-4000-8000-000000000007'),1::bigint,'published photo reference retained');
select is((select count(*) from storage.objects where name='e3400000-0000-4000-8000-000000000002/real.jpg'),1::bigint,'Storage object untouched');
select is((select progress_percent from public.project_stages where id='e3400000-0000-4000-8000-000000000003'),60,'published percentage retained');
select ok((select visible and photos_visible from public.project_stage_client_visibility where project_stage_id='e3400000-0000-4000-8000-000000000003'),'visibility settings preserved');
select is((select encrypted_password from auth.users where id='e3400000-0000-4000-8000-000000000001'),'unchanged-sentinel','existing password unchanged');
select lives_ok($$select public.prepare_demo_reseed('a1500000-0000-4000-8000-000000000003')$$,'reseed preparation is repeatable');
select ok(not has_function_privilege('authenticated','public.prepare_demo_reseed(uuid)','EXECUTE'),'tenant accounts cannot call reseed helper');
select * from finish();
rollback;
