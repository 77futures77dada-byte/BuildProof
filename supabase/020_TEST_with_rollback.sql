-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C3: optional helper, never seeds live data during migration application.
create or replace function public.seed_demo_pending_reports(p_company_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_project uuid; v_link uuid; v_stage record; v_report uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.company_id=p_company_id and p.role='gc' and u.email in
      ('demo-et@demo.buildproof.test','demo-ru@demo.buildproof.test','demo-en@demo.buildproof.test')
    and p_company_id in ('a1500000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000003')) then
    raise exception 'not_demo_company';
  end if;
  select wl.project_id,wl.id into v_project,v_link from public.worker_links wl
    join public.projects p on p.id=wl.project_id where p.company_id=p_company_id and wl.revoked_at is null and wl.expires_at>now() order by wl.created_at limit 1;
  if v_link is null then raise exception 'demo_link_required'; end if;
  for v_stage in select ps.id,ps.progress_percent,st.sort_order from public.project_stages ps
    join public.stage_templates st on st.id=ps.stage_template_id
    where ps.project_id=v_project and st.sort_order in (1,2)
  loop
    if not exists(select 1 from public.stage_reports where project_stage_id=v_stage.id and status='pending' and worker_link_id=v_link) then
      insert into public.stage_reports(project_stage_id,project_id,worker_link_id,old_percent,new_percent,
        claimed_percent,previous_confirmed_percent,confirmed_percent,status,taken_at,device_time)
      values(v_stage.id,v_project,v_link,v_stage.progress_percent,95,95,v_stage.progress_percent,
        v_stage.progress_percent,'pending',now(),now()) returning id into v_report;
      insert into public.photos(project_id,project_stage_id,storage_path,report_id)
        values(v_project,v_stage.id,v_project::text||'/demo-placeholder/review-'||v_stage.sort_order||'.jpg',v_report);
    end if;
  end loop;
end $$;
revoke all on function public.seed_demo_pending_reports(uuid) from public,anon,authenticated;
grant execute on function public.seed_demo_pending_reports(uuid) to service_role;

notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(6);
insert into public.companies(id,name,payment_status,trial_ends_at) values
 ('ec000000-0000-4000-8000-000000000001','QA A','active',now()+interval '10 days'),('ec000000-0000-4000-8000-000000000002','QA B','active',now()+interval '10 days');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('ec000000-0000-4000-8000-000000000003','owner@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000004','foreman@qa-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000005','worker@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000006','owner@other-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000008','unverified@qa-r1.test',null,'{}','{}'),('ec000000-0000-4000-8000-000000000009','new@qa-r1.test',now(),'{}','{}');
insert into public.profiles(id,company_id,role,full_name) values
 ('ec000000-0000-4000-8000-000000000003','ec000000-0000-4000-8000-000000000001','gc','Owner'),('ec000000-0000-4000-8000-000000000004','ec000000-0000-4000-8000-000000000001','foreman','Foreman'),('ec000000-0000-4000-8000-000000000005','ec000000-0000-4000-8000-000000000001','worker','Worker'),('ec000000-0000-4000-8000-000000000006','ec000000-0000-4000-8000-000000000002','gc','Other');
insert into public.projects(id,company_id,name,budget) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000001','Project A',1234),('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000002','Project B',9999);
insert into public.project_access(project_id,user_id) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000004'),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000005');
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010',id,80 from public.stage_templates order by sort_order limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000010',id,99 from public.stage_templates order by sort_order offset 1 limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000011',id,0 from public.stage_templates order by sort_order limit 1;
insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at) values
 ('ec000000-0000-4000-8000-000000000015','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Mart',encode(digest('qa-worker','sha256'),'hex'),now()+interval '10 days'),
 ('ec000000-0000-4000-8000-000000000016','ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000006','Other worker',encode(digest('qa-other','sha256'),'hex'),now()+interval '10 days');
insert into public.client_links(id,project_id,created_by,display_name,token_hash,expires_at)
 values('ec000000-0000-4000-8000-000000000017','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Client link',encode(digest('qa-client','sha256'),'hex'),now()+interval '10 days');
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values
 ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012',true,true),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013',false,false);
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,claimed_percent,
 previous_confirmed_percent,confirmed_percent,status,created_at,reviewed_at,taken_at) values
 ('ec000000-0000-4000-8000-000000000018','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',0,40,40,0,40,'confirmed',now()-interval '4 days',now(),now()-interval '4 days'),
 ('ec000000-0000-4000-8000-000000000019','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',40,60,60,40,60,'confirmed',now()-interval '2 days',now()-interval '2 days',now()-interval '2 days'),
 ('ec000000-0000-4000-8000-000000000020','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',60,80,80,60,80,'accepted',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000021','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',80,20,20,60,60,'pending',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000022','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000015',0,99,99,0,99,'confirmed',now(),now(),now());
insert into public.photos(id,project_id,project_stage_id,storage_path,report_id)
 values('ec000000-0000-4000-8000-000000000023','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010'::text||'/qa.jpg','ec000000-0000-4000-8000-000000000019');
insert into public.tasks(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal task');
insert into public.issues(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal issue');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select throws_ok($$select public.seed_demo_pending_reports('ec000000-0000-4000-8000-000000000001')$$,'P0001','not_demo_company','demo helper refuses a real firm');
reset role;
select set_config('request.jwt.claims','{}',true);
-- Works on a clean database and on production, where the demo company and demo-et already exist (this block rolls back).
insert into public.companies(id,name,payment_status) values('a1500000-0000-4000-8000-000000000002','Demo','active') on conflict (id) do nothing;
update public.companies set payment_status='active' where id='a1500000-0000-4000-8000-000000000002';
do $fx$ begin
  insert into auth.users(id,email,encrypted_password) values('ed000000-0000-4000-8000-000000000001',
    case when exists(select 1 from auth.users where lower(email)='demo-et@demo.buildproof.test') then 'qa-r1-demo-gc@demo.buildproof.test' else 'demo-et@demo.buildproof.test' end,
    'unchanged-sentinel');
end $fx$;
insert into public.profiles(id,company_id,role,full_name) values('ed000000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000002','gc','QA Demo GC');
insert into public.projects(id,company_id,name) values('ed000000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000002','Demo project');
insert into public.project_stages(project_id,stage_template_id,progress_percent)
 select 'ed000000-0000-4000-8000-000000000002',id,50 from public.stage_templates where sort_order in (1,2);
-- Existing demo links must not redirect this transactional fixture's helper call.
update public.worker_links set revoked_at=coalesce(revoked_at,now()) where project_id in
 (select id from public.projects where company_id='a1500000-0000-4000-8000-000000000002');
insert into public.worker_links(project_id,created_by,display_name,token_hash,expires_at,created_at)
 values('ed000000-0000-4000-8000-000000000002','ed000000-0000-4000-8000-000000000001','Demo worker',repeat('d',64),now()+interval '9 days',now()-interval '80 days');
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select lives_ok($$select public.seed_demo_pending_reports('a1500000-0000-4000-8000-000000000002')$$,'creates demo review queue');
select lives_ok($$select public.seed_demo_pending_reports('a1500000-0000-4000-8000-000000000002')$$,'rerun does not duplicate pending queue');
select is((select count(*) from public.stage_reports where project_id='ed000000-0000-4000-8000-000000000002' and status='pending' and new_percent-previous_confirmed_percent>25),2::bigint,'two pending jumps over threshold');
select is((select encrypted_password from auth.users where id='ed000000-0000-4000-8000-000000000001'),'unchanged-sentinel','demo helper does not mutate password');
select ok(not has_function_privilege('authenticated','public.seed_demo_pending_reports(uuid)','EXECUTE'),'demo helper is admin-only');
reset role;
select * from finish();

rollback;
