-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C10: complete JSON plus flat CSV author names; no automatic deletion after trial.
create or replace function public.export_company_data(p_company_id uuid,p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and company_id=p_company_id and role='gc') then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'company',to_jsonb(c),
    'projects',coalesce((select jsonb_agg(jsonb_build_object(
      'project',to_jsonb(p),
      'stages',coalesce((select jsonb_agg(to_jsonb(ps)||jsonb_build_object('stage_name',st.name) order by st.sort_order)
        from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id where ps.project_id=p.id),'[]'::jsonb),
      'reports',coalesce((select jsonb_agg(jsonb_build_object('report',to_jsonb(sr)||jsonb_build_object('author_name',coalesce((select full_name from public.profiles where id=sr.reporter_id),(select display_name from public.worker_links where id=sr.worker_link_id))),'history',coalesce((
        select jsonb_agg(to_jsonb(sh) order by sh.changed_at,sh.id) from public.stage_history sh where sh.report_id=sr.id
      ),'[]'::jsonb),'photos',coalesce((select jsonb_agg(to_jsonb(ph) order by ph.uploaded_at,ph.id)
        from public.photos ph where ph.report_id=sr.id),'[]'::jsonb)) order by sr.created_at,sr.id)
        from public.stage_reports sr where sr.project_id=p.id),'[]'::jsonb),
      'history',coalesce((select jsonb_agg(to_jsonb(sh) order by sh.changed_at,sh.id) from public.stage_history sh
        join public.project_stages ps on ps.id=sh.project_stage_id where ps.project_id=p.id),'[]'::jsonb),
      'issues',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at,i.id) from public.issues i where i.project_id=p.id),'[]'::jsonb),
      'tasks',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at,t.id) from public.tasks t where t.project_id=p.id),'[]'::jsonb),
      'photos',coalesce((select jsonb_agg(to_jsonb(ph) order by ph.uploaded_at,ph.id) from public.photos ph where ph.project_id=p.id),'[]'::jsonb)
    ) order by p.created_at,p.id) from public.projects p where p.company_id=p_company_id),'[]'::jsonb)
  ) into v_result from public.companies c where c.id=p_company_id;
  if v_result is null then raise exception 'company_not_found'; end if;
  return v_result;
end $$;

notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(3);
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
select is(public.export_company_data('ec000000-0000-4000-8000-000000000001','ec000000-0000-4000-8000-000000000003')->'projects'->0->'reports'->0->'report'->>'author_name','Mart','export includes worker-link author');
select throws_ok($$select public.export_company_data('ec000000-0000-4000-8000-000000000002','ec000000-0000-4000-8000-000000000003')$$,'P0001','forbidden','foreign export denied');
reset role;
select set_config('request.jwt.claims','{}',true);
update public.companies set payment_status='trial',trial_ends_at=now()-interval '1 day' where id='ec000000-0000-4000-8000-000000000001';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select lives_ok($$select public.export_company_data('ec000000-0000-4000-8000-000000000001','ec000000-0000-4000-8000-000000000003')$$,'read-only export is retained');

reset role;
select * from finish();

rollback;
