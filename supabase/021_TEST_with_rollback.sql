-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C8: explicit responsible owner. Never guess an owner by UUID ordering.
alter table public.companies add column if not exists contact_phone text;
alter table public.companies add column if not exists contact_email text;
alter table public.projects add column if not exists responsible_gc_id uuid references public.profiles(id);
grant select(responsible_gc_id) on public.projects to authenticated;
create or replace function public.set_project_responsible_gc()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' and new.responsible_gc_id is null and exists(
    select 1 from public.profiles where id=auth.uid() and role='gc' and company_id=new.company_id
  ) then new.responsible_gc_id:=auth.uid(); end if;
  if new.responsible_gc_id is not null and not exists(select 1 from public.profiles
    where id=new.responsible_gc_id and role='gc' and company_id=new.company_id) then
    raise exception 'invalid_responsible_gc';
  end if;
  return new;
end $$;
drop trigger if exists projects_responsible_gc on public.projects;
create trigger projects_responsible_gc before insert or update on public.projects
  for each row execute function public.set_project_responsible_gc();
-- Historical creator data did not exist. Company contact remains available until an owner is assigned.
create or replace function public.set_contractor_contact(p_phone text,p_email text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  if length(coalesce(p_phone,''))>40 or length(coalesce(p_email,''))>254
    or (nullif(btrim(p_email),'') is not null and p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'invalid_contact';
  end if;
  update public.companies set contact_phone=nullif(btrim(p_phone),''),contact_email=nullif(btrim(p_email),'')
    where id=public.current_user_company_id();
end $$;
revoke all on function public.set_contractor_contact(text,text) from public,anon;
grant execute on function public.set_contractor_contact(text,text) to authenticated;
notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(4);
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

update public.projects set responsible_gc_id='ec000000-0000-4000-8000-000000000003' where id='ec000000-0000-4000-8000-000000000010';
select throws_ok($$update public.projects set responsible_gc_id='ec000000-0000-4000-8000-000000000006' where id='ec000000-0000-4000-8000-000000000010'$$,'P0001','invalid_responsible_gc','foreign contact cannot be assigned');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select lives_ok($$select public.set_contractor_contact('+3725555555','info@qa.test')$$,'owner can set published contact');
reset role;
select set_config('request.jwt.claims','{}',true);
select is((select contact_phone from public.companies where id='ec000000-0000-4000-8000-000000000001'),'+3725555555','contact stored');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000005","email":"worker@qa-r1.test"}',true);
select throws_ok($$select public.set_contractor_contact('12345','info@qa.test')$$,'P0001','forbidden','worker cannot replace contractor contact');

reset role;
select * from finish();

rollback;
