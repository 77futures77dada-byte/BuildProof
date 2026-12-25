-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C1: client accounts are retired; existing rows are quarantined, never promoted/deleted.
create or replace function public.has_project_access(p_project_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and public.current_user_role() in ('gc','foreman','worker')
    and exists(select 1 from public.projects p where p.id=p_project_id
      and p.company_id=public.current_user_company_id()
      and (public.current_user_role()='gc' or exists(select 1 from public.project_access a
        where a.project_id=p.id and a.user_id=auth.uid())))
$$;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using
 (public.current_user_role() in ('gc','foreman','worker') and (id=auth.uid() or company_id=public.current_user_company_id()));
drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select to authenticated using
 (public.current_user_role() in ('gc','foreman','worker') and id=public.current_user_company_id());
create or replace function public.reject_client_role()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.role='client' then raise exception 'invalid_role'; end if;
  return new;
end $$;
drop trigger if exists profiles_reject_client_role on public.profiles;
create trigger profiles_reject_client_role before insert or update of role on public.profiles
  for each row execute function public.reject_client_role();
-- Column grants apply to every JWT role, including gc. Owners use the scoped RPC below.
revoke select on public.projects from authenticated,anon;
do $$ declare cols text; begin
  select string_agg(quote_ident(column_name),',') into cols from information_schema.columns
    where table_schema='public' and table_name='projects' and column_name<>'budget';
  execute 'grant select ('||cols||') on public.projects to authenticated';
end $$;
revoke select(budget) on public.projects from authenticated,anon;
create or replace function public.project_budget(p_project_id uuid)
returns numeric language plpgsql stable security definer set search_path=public as $$
begin
  if public.current_user_role() is distinct from 'gc' or not public.has_project_access(p_project_id) then
    raise exception 'forbidden';
  end if;
  return (select budget from public.projects where id=p_project_id);
end $$;
revoke all on function public.project_budget(uuid) from public,anon;
grant execute on function public.project_budget(uuid) to authenticated;
notify pgrst,'reload schema';

create or replace function public.current_user_company_id()
returns uuid language plpgsql stable security definer set search_path=public as $$
declare v_company_id uuid; v_email text:=lower(coalesce(auth.jwt()->>'email',''));
begin
  if public.current_user_role() is distinct from 'gc' and public.current_user_role() is distinct from 'foreman' and public.current_user_role() is distinct from 'worker' then return null; end if;
  select p.company_id into v_company_id from public.profiles p where p.id=auth.uid();
  if v_company_id is null or lower(split_part(v_email,'@',2)) is distinct from public.company_email_domain(v_company_id) then
    return null;
  end if;
  return v_company_id;
end $$;

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(14);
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

insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/qa.jpg','{"size":12}');
insert into public.stage_history(project_stage_id,old_percent,new_percent) values('ec000000-0000-4000-8000-000000000012',40,60);
-- Simulate an existing legacy row; new client inserts must be rejected.
alter table public.profiles disable trigger profiles_reject_client_role;
insert into auth.users(id,email) values('ec000000-0000-4000-8000-000000000007','legacy@qa-r1.test');
insert into public.profiles(id,company_id,role,full_name) values('ec000000-0000-4000-8000-000000000007','ec000000-0000-4000-8000-000000000001','client','QA Client');
alter table public.profiles enable trigger profiles_reject_client_role;
insert into public.project_access(project_id,user_id) values('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000007');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000007","email":"legacy@qa-r1.test"}',true);
select is((select count(*) from public.stage_reports),0::bigint,'legacy client sees no reports');
select is((select count(*) from public.photos),0::bigint,'legacy client sees no photos');
select is((select count(*) from public.tasks),0::bigint,'legacy client sees no tasks');
select is((select count(*) from public.issues),0::bigint,'legacy client sees no issues');
select is((select count(*) from public.profiles),0::bigint,'legacy client sees no profiles');
select is((select count(*) from public.projects),0::bigint,'legacy client sees no projects');
select is((select count(*) from storage.objects where bucket_id='project-photos'),0::bigint,'legacy client sees no Storage objects');
select is((select count(*) from public.stage_history),0::bigint,'legacy client sees no stage history');
select throws_ok($$select budget from public.projects$$,'42501',null,'budget column is not granted');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000005","email":"worker@qa-r1.test"}',true);
select is((select count(*) from public.projects),1::bigint,'assigned worker retains project read');
select throws_ok($$select public.project_budget('ec000000-0000-4000-8000-000000000010')$$,'P0001','forbidden','worker cannot read budget RPC');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select is(public.project_budget('ec000000-0000-4000-8000-000000000010'),1234::numeric,'owner can read own budget');
select throws_ok($$select public.project_budget('ec000000-0000-4000-8000-000000000011')$$,'P0001','forbidden','foreign budget stays private');
reset role;
select set_config('request.jwt.claims','{}',true);
select throws_ok($$update public.profiles set role='client' where id='ec000000-0000-4000-8000-000000000005'$$,'P0001','invalid_role','new client role rejected');

reset role;
select * from finish();

rollback;
