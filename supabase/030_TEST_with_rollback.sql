-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C10: explicit operator workflow only. Nothing schedules deletion after a trial.
create table if not exists public.company_deletion_jobs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null unique,
 operator text not null, created_at timestamptz not null default now(), completed_at timestamptz,
 project_ids uuid[] not null, user_ids uuid[] not null,
 status text not null default 'storage_pending' check(status in ('storage_pending','auth_pending','completed'))
);
alter table public.company_deletion_jobs enable row level security;
revoke all on public.company_deletion_jobs from public,anon,authenticated;
grant select on public.company_deletion_jobs to service_role;
create or replace function public.begin_company_deletion(p_company_id uuid,p_operator text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_job public.company_deletion_jobs%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if nullif(btrim(p_operator),'') is null or length(p_operator)>120 then raise exception 'invalid_operator'; end if;
  perform pg_advisory_xact_lock(hashtextextended('delete-company:'||p_company_id::text,0));
  select * into v_job from public.company_deletion_jobs where company_id=p_company_id;
  if found then return to_jsonb(v_job); end if;
  perform 1 from public.companies where id=p_company_id for update;
  if not found then raise exception 'company_not_found'; end if;
  -- The company row lock serializes Storage guards and project FK inserts.
  update public.companies set payment_status='canceled',trial_ends_at=least(trial_ends_at,now()) where id=p_company_id;
  insert into public.company_deletion_jobs(company_id,operator,project_ids,user_ids)
    values(p_company_id,btrim(p_operator),
      array(select id from public.projects where company_id=p_company_id),
      array(select id from public.profiles where company_id=p_company_id)) returning * into v_job;
  return to_jsonb(v_job);
end $$;
create or replace function public.finalize_company_deletion(p_job_id uuid)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_job public.company_deletion_jobs%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select * into v_job from public.company_deletion_jobs where id=p_job_id for update;
  if not found then raise exception 'deletion_job_not_found'; end if;
  if v_job.status<>'storage_pending' then return to_jsonb(v_job); end if;
  perform 1 from public.companies where id=v_job.company_id for update;
  if exists(select 1 from storage.objects where bucket_id='project-photos'
    and split_part(name,'/',1)=any(v_job.project_ids::text[])) then raise exception 'storage_not_empty'; end if;
  if exists(select 1 from public.projects where company_id=v_job.company_id and not id=any(v_job.project_ids))
    or exists(select 1 from public.profiles where company_id=v_job.company_id and not id=any(v_job.user_ids)) then
    raise exception 'deletion_scope_changed';
  end if;
  -- Remove dependents before their report/stage parents to avoid SET NULL
  -- updates in paused/read-only projects. Only DELETE gets a job-scoped exemption.
  delete from public.stage_history where project_stage_id in (select id from public.project_stages where project_id=any(v_job.project_ids));
  delete from public.photos where project_id=any(v_job.project_ids);
  delete from public.worker_report_upload_reservations where worker_link_id in (select id from public.worker_links where project_id=any(v_job.project_ids));
  delete from public.stage_reports where project_id=any(v_job.project_ids);
  delete from public.tasks where project_id=any(v_job.project_ids);
  delete from public.issues where project_id=any(v_job.project_ids);
  delete from public.projects where company_id=v_job.company_id;
  delete from public.invite_log where company_id=v_job.company_id;
  delete from public.company_export_log where company_id=v_job.company_id;
  delete from public.profiles where company_id=v_job.company_id;
  delete from public.companies where id=v_job.company_id;
  update public.company_deletion_jobs set status='auth_pending' where id=p_job_id returning * into v_job;
  return to_jsonb(v_job);
end $$;
create or replace function public.complete_company_deletion(p_job_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_job public.company_deletion_jobs%rowtype;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select * into v_job from public.company_deletion_jobs where id=p_job_id for update;
  if not found then raise exception 'deletion_job_not_found'; end if;
  if v_job.status='storage_pending' or exists(select 1 from auth.users where id=any(v_job.user_ids)) then
    raise exception 'deletion_incomplete';
  end if;
  update public.company_deletion_jobs set status='completed',completed_at=coalesce(completed_at,now()) where id=p_job_id;
end $$;
revoke all on function public.begin_company_deletion(uuid,text),public.finalize_company_deletion(uuid),public.complete_company_deletion(uuid) from public,anon,authenticated;
grant execute on function public.begin_company_deletion(uuid,text),public.finalize_company_deletion(uuid),public.complete_company_deletion(uuid) to service_role;
notify pgrst,'reload schema';

create or replace function public.billing_guard_project_write()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_project_id uuid; v_company_id uuid; v_status text; v_subject uuid;
begin
  if tg_op='DELETE' and tg_table_name='worker_report_upload_reservations' then return old; end if;
  if tg_op='UPDATE' and tg_table_name in ('worker_links','client_links') then
    if (to_jsonb(new)-'last_used_at'-'revoked_at')=(to_jsonb(old)-'last_used_at'-'revoked_at')
       and (old.revoked_at is null or new.revoked_at is not null) then
      return new;
    end if;
  end if;
  if tg_table_name='projects' then
    if tg_op='DELETE' then v_company_id:=old.company_id; else v_company_id:=new.company_id; end if;
  else
    if tg_table_name='stage_history' then
      if tg_op='DELETE' then v_subject:=old.project_stage_id; else v_subject:=new.project_stage_id; end if;
      select ps.project_id into v_project_id from public.project_stages ps where ps.id=v_subject;
    elsif tg_table_name='worker_report_upload_reservations' then
      if tg_op='DELETE' then v_subject:=old.worker_link_id; else v_subject:=new.worker_link_id; end if;
      select wl.project_id into v_project_id from public.worker_links wl where wl.id=v_subject;
    else
      if tg_op='DELETE' then v_project_id:=old.project_id; else v_project_id:=new.project_id; end if;
    end if;
    if v_project_id is not null then
      select p.company_id,p.status into v_company_id,v_status from public.projects p where p.id=v_project_id;
    end if;
    if v_company_id is null then
      if tg_op='DELETE' then return old; end if; -- parent already gone (cascade delete)
      raise exception 'project_not_found';
    end if;
  end if;
  if tg_op='DELETE' and auth.role()='service_role' and exists(select 1 from public.company_deletion_jobs
    where company_id=v_company_id and status='storage_pending') then return old; end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  -- A paused object is read-only until the owner resumes it (pausing stops billing, so work must stop too).
  if tg_table_name<>'projects' and v_status='paused' then raise exception 'project_paused'; end if;
  if tg_table_name='projects' and tg_op<>'DELETE' then
    if tg_op='UPDATE' and new.company_id is distinct from old.company_id then raise exception 'project_company_immutable'; end if;
    if new.status<>'completed' and (tg_op='INSERT' or old.status='completed') then
      perform pg_advisory_xact_lock(hashtextextended('company-projects:'||new.company_id::text,0));
      if (select count(*) from public.projects p where p.company_id=new.company_id and p.status<>'completed')>=10 then
        raise exception 'active_project_limit';
      end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(15);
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


insert into storage.objects(bucket_id,name,metadata) values('project-photos','ec000000-0000-4000-8000-000000000010/block.jpg','{"size":12}');
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,status)
 values('ed300000-0000-4000-8000-000000000001','ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000016',0,40,'pending');
insert into public.stage_history(project_stage_id,old_percent,new_percent,report_id)
 values('ec000000-0000-4000-8000-000000000014',0,40,'ed300000-0000-4000-8000-000000000001');
insert into public.photos(project_id,project_stage_id,storage_path,report_id)
 values('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000011/remove.jpg','ed300000-0000-4000-8000-000000000001');
insert into public.worker_report_upload_reservations(worker_link_id,client_request_id,report_id)
 values('ec000000-0000-4000-8000-000000000016','ed300000-0000-4000-8000-000000000002','ed300000-0000-4000-8000-000000000001');
update public.projects set status='paused' where id='ec000000-0000-4000-8000-000000000011';
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select lives_ok($$select public.begin_company_deletion('ec000000-0000-4000-8000-000000000001','QA operator')$$,'explicit deletion job created');
select is(public.company_can_write('ec000000-0000-4000-8000-000000000001'),false,'job freezes business writes');
select throws_ok($$select public.finalize_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000001'))$$,'P0001','storage_not_empty','SQL cannot delete company before Storage API removed bytes');
select lives_ok($$select public.begin_company_deletion('ec000000-0000-4000-8000-000000000002','QA operator')$$,'second company job created');
select lives_ok($$select public.finalize_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'company without remaining files is deleted');
select is((select count(*) from public.projects where company_id='ec000000-0000-4000-8000-000000000002'),0::bigint,'company projects removed');
select is((select count(*) from public.stage_reports where id='ed300000-0000-4000-8000-000000000001'),0::bigint,'paused company reports removed');
select is((select count(*) from public.photos where project_id='ec000000-0000-4000-8000-000000000011'),0::bigint,'report photos removed before reports');
select is((select count(*) from public.profiles where company_id='ec000000-0000-4000-8000-000000000002'),0::bigint,'company profiles removed');
select is((select count(*) from public.worker_links where project_id='ec000000-0000-4000-8000-000000000011'),0::bigint,'links removed');
select is((select count(*) from storage.objects where name like 'ec000000-0000-4000-8000-000000000011/%'),0::bigint,'no company Storage files remain');
select throws_ok($$select public.complete_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'P0001','deletion_incomplete','completion waits for Auth API');
delete from auth.users where id='ec000000-0000-4000-8000-000000000006';
select lives_ok($$select public.complete_company_deletion((select id from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'))$$,'completion verified');
select is((select status from public.company_deletion_jobs where company_id='ec000000-0000-4000-8000-000000000002'),'completed','audit survives company removal');
select ok(not has_function_privilege('authenticated','public.begin_company_deletion(uuid,text)','EXECUTE'),'tenant accounts cannot start company deletion');

select * from finish();

rollback;
