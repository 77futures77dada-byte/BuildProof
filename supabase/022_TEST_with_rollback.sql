-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C14: no anonymous table privileges; the service API is the only public entry.
create table if not exists public.access_requests (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 name text not null check(length(name) between 1 and 80), company text not null check(length(company)<=120),
 phone text, email text, objects_bucket text check(objects_bucket in ('1','2-3','4-10','10+')),
 locale text not null check(locale in ('et','ru','en')), user_agent text,
 ip_hash text not null, status text not null default 'new' check(status in ('new','contacted','accepted','rejected')),
 check(nullif(phone,'') is not null or nullif(email,'') is not null)
);
create index if not exists access_requests_ip_created on public.access_requests(ip_hash,created_at);
create index if not exists access_requests_email_created on public.access_requests(email,created_at);
alter table public.access_requests enable row level security;
revoke all on public.access_requests from public,anon,authenticated;
grant select,insert,update on public.access_requests to service_role;
create or replace function public.submit_access_request(
 p_name text,p_company text,p_phone text,p_email text,p_objects_bucket text,p_locale text,p_user_agent text,p_ip_hash text
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  p_name:=btrim(p_name); p_company:=coalesce(btrim(p_company),''); p_phone:=nullif(btrim(p_phone),''); p_email:=nullif(lower(btrim(p_email)),'');
  if p_name is null or length(p_name) not between 1 and 80 or length(p_company)>120
    or (p_phone is null and p_email is null) or length(p_phone)>40 or length(p_email)>254
    or (p_email is not null and p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
    or p_objects_bucket not in ('1','2-3','4-10','10+')
    or p_locale is null or p_locale not in ('et','ru','en') or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid';
  end if;
  -- Fixed lock order prevents races across instances and deadlocks between email/IP quotas.
  perform pg_advisory_xact_lock(hashtextextended('access-ip:'||p_ip_hash,0));
  if p_email is not null then perform pg_advisory_xact_lock(hashtextextended('access-email:'||p_email,0)); end if;
  if (select count(*) from public.access_requests where ip_hash=p_ip_hash and created_at>now()-interval '1 hour')>=5
    or (p_email is not null and (select count(*) from public.access_requests where email=p_email and created_at>now()-interval '1 hour')>=3) then
    raise exception 'rate_limited';
  end if;
  insert into public.access_requests(name,company,phone,email,objects_bucket,locale,user_agent,ip_hash)
    values(p_name,p_company,p_phone,p_email,p_objects_bucket,p_locale,left(p_user_agent,500),p_ip_hash) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.submit_access_request(text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_access_request(text,text,text,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(8);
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
select lives_ok($$select public.submit_access_request('Mart','Firm',null,'a@test.ee','1','et','agent',repeat('a',64))$$,'valid request inserted');
select lives_ok($$select public.submit_access_request('Mart','Firm',null,'a@test.ee','1','et','agent',repeat('b',64))$$,'second email request');
select lives_ok($$select public.submit_access_request('Mart','Firm',null,'a@test.ee','1','et','agent',repeat('c',64))$$,'third email request');
select throws_ok($$select public.submit_access_request('Mart','Firm',null,'a@test.ee','1','et','agent',repeat('d',64))$$,'P0001','rate_limited','fourth email request rejected');
select lives_ok($$select public.submit_access_request('Mart','Firm','55555',null,'1','et','agent',repeat('f',64)) from generate_series(1,5)$$,'first five IP requests accepted');
select throws_ok($$select public.submit_access_request('Mart','Firm','55555',null,'1','et','agent',repeat('f',64))$$,'P0001','rate_limited','sixth IP request rejected');
select throws_ok($$select public.submit_access_request('','Firm',null,null,'1','et','agent',repeat('e',64))$$,'P0001','invalid','empty request rejected');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select throws_ok($$select * from public.access_requests$$,'42501',null,'firm owner cannot read product leads');

reset role;
select * from finish();

rollback;
