-- Apply after the preceding numbered migration.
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

commit;
