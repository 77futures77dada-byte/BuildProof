-- Trial, read-only gate and per-object active-time billing. Payment provider integration is intentionally absent.
alter table public.companies
  add column trial_ends_at timestamptz not null default (now()+interval '30 days'),
  add column payment_status text not null default 'trial'
    check (payment_status in ('trial','active','past_due','canceled'));
revoke select on public.companies from authenticated;
grant select (id,name) on public.companies to authenticated;

create table public.project_billing_periods (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  check (ended_at is null or ended_at>=started_at)
);
create unique index project_billing_periods_one_open_idx on public.project_billing_periods(project_id) where ended_at is null;
create index project_billing_periods_project_start_idx on public.project_billing_periods(project_id,started_at);
alter table public.project_billing_periods enable row level security;
revoke all on public.project_billing_periods from public,anon,authenticated;
grant select on public.project_billing_periods to service_role;

-- Active projects at migration time begin accruing from this month's first day (or creation day).
insert into public.project_billing_periods(project_id,started_at)
select p.id,greatest(p.created_at,date_trunc('month',now() at time zone 'Europe/Tallinn') at time zone 'Europe/Tallinn')
from public.projects p where p.status='active';

create or replace function public.company_can_write(p_company_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.companies c where c.id=p_company_id
    and (c.payment_status='active' or c.trial_ends_at>now()))
$$;
revoke all on function public.company_can_write(uuid) from public,anon,authenticated,service_role;

create or replace function public.current_company_can_write()
returns boolean language sql stable security definer set search_path=public as $$
  select public.company_can_write(public.current_user_company_id())
$$;
revoke all on function public.current_company_can_write() from public,anon;
grant execute on function public.current_company_can_write() to authenticated,service_role;

create or replace function public.billing_guard_project_write()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_project_id uuid; v_company_id uuid; v_status text; v_subject uuid;
begin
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
create trigger billing_guard_projects before insert or update or delete on public.projects
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_project_access before insert or update or delete on public.project_access
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_project_stages before insert or update or delete on public.project_stages
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_stage_history before insert or update or delete on public.stage_history
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_stage_reports before insert or update or delete on public.stage_reports
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_photos before insert or update or delete on public.photos
  for each row execute function public.billing_guard_project_write();
create or replace function public.enforce_photo_project_path()
returns trigger language plpgsql set search_path=public as $$
begin
  if split_part(new.storage_path,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or lower(split_part(new.storage_path,'/',1))<>new.project_id::text then
    raise exception 'photo_project_path_mismatch';
  end if;
  return new;
end $$;
create trigger photo_project_path_guard before insert or update of project_id,storage_path on public.photos
  for each row execute function public.enforce_photo_project_path();
create trigger billing_guard_tasks before insert or update or delete on public.tasks
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_issues before insert or update or delete on public.issues
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_worker_links before insert or update or delete on public.worker_links
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_client_links before insert or update or delete on public.client_links
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_client_visibility before insert or update or delete on public.project_stage_client_visibility
  for each row execute function public.billing_guard_project_write();
create trigger billing_guard_upload_reservations before insert or update or delete on public.worker_report_upload_reservations
  for each row execute function public.billing_guard_project_write();

create or replace function public.maintain_project_billing_period()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    if new.status='active' then
      insert into public.project_billing_periods(project_id,started_at) values(new.id,new.created_at);
    end if;
  elsif old.status='active' and new.status<>'active' then
    update public.project_billing_periods set ended_at=now()
      where project_id=new.id and ended_at is null;
  elsif old.status<>'active' and new.status='active' then
    insert into public.project_billing_periods(project_id,started_at) values(new.id,now());
  end if;
  return new;
end $$;
create trigger project_billing_period_state after insert or update on public.projects
  for each row execute function public.maintain_project_billing_period();

create or replace function public.company_storage_used(p_company_id uuid)
returns bigint language sql stable security definer set search_path=public,storage as $$
  select coalesce(sum(case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end),0)::bigint
  from storage.objects o join public.projects p
    on case when (storage.foldername(o.name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then ((storage.foldername(o.name))[1])::uuid else null end=p.id
  where o.bucket_id='project-photos' and p.company_id=p_company_id
$$;
revoke all on function public.company_storage_used(uuid) from public,anon,authenticated;
grant execute on function public.company_storage_used(uuid) to service_role;

create or replace function public.guard_project_photo_storage()
returns trigger language plpgsql security definer set search_path=public,storage as $$
declare v_name text; v_bucket text; v_project_id uuid; v_company_id uuid; v_size bigint; v_object_id uuid;
begin
  if tg_op='DELETE' then v_name:=old.name; v_bucket:=old.bucket_id; v_object_id:=old.id;
  else v_name:=new.name; v_bucket:=new.bucket_id; v_object_id:=new.id; end if;
  if v_bucket<>'project-photos' then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if (storage.foldername(v_name))[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'invalid_photo_path';
  end if;
  v_project_id:=((storage.foldername(v_name))[1])::uuid;
  select p.company_id into v_company_id from public.projects p where p.id=v_project_id;
  if v_company_id is null then raise exception 'project_not_found'; end if;
  perform 1 from public.companies c where c.id=v_company_id for update;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  if tg_op='DELETE' then return old; end if;
  if coalesce(new.metadata->>'size','') !~ '^[0-9]+$' then raise exception 'storage_size_missing'; end if;
  v_size:=(new.metadata->>'size')::bigint;
  if (
       public.company_storage_used(v_company_id)
       - (case when tg_op='UPDATE' and old.bucket_id='project-photos' then
            (case when old.metadata->>'size' ~ '^[0-9]+$' then (old.metadata->>'size')::bigint else 0 end)
          else 0 end)
       + v_size > 50::bigint*1024*1024*1024
     ) then raise exception 'storage_limit_exceeded'; end if;
  return new;
end $$;
create trigger project_photo_storage_limit before insert or update or delete on storage.objects
  for each row execute function public.guard_project_photo_storage();

-- The storage trigger is the authoritative 50 GiB enforcement path. Keep Storage RLS aligned for direct clients.
drop policy if exists project_photos_insert on storage.objects;
create policy project_photos_insert on storage.objects for insert to authenticated with check
 (bucket_id='project-photos' and array_length(storage.foldername(name),1)>=2
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.current_user_role() in ('gc','foreman','worker')
  and public.has_project_access(((storage.foldername(name))[1])::uuid)
  and public.current_company_can_write());

-- Do not let a photos-row path grant Storage access to another firm's object.
drop policy if exists project_photos_select on storage.objects;
create policy project_photos_select on storage.objects for select to authenticated using
 (bucket_id='project-photos' and
  case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_project_access(((storage.foldername(name))[1])::uuid) else false end);

drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects for insert to authenticated with check
 (company_id=public.current_user_company_id() and public.current_user_role()='gc' and public.current_company_can_write());
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated using
 (company_id=public.current_user_company_id() and public.current_user_role()='gc' and public.current_company_can_write()) with check
 (company_id=public.current_user_company_id() and public.current_user_role()='gc' and public.current_company_can_write());
drop policy if exists project_access_write on public.project_access;
create policy project_access_write on public.project_access for all to authenticated using
 (public.current_user_role()='gc' and public.current_company_can_write() and exists(select 1 from public.projects p where p.id=project_id and p.company_id=public.current_user_company_id()))
 with check (public.current_user_role()='gc' and public.current_company_can_write() and exists(select 1 from public.projects p where p.id=project_id and p.company_id=public.current_user_company_id()));
drop policy if exists stages_write on public.project_stages;
create policy stages_write on public.project_stages for all to authenticated using
 (public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman') and public.current_company_can_write()) with check
 (public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman') and public.current_company_can_write());
drop policy if exists stage_history_insert on public.stage_history;
create policy stage_history_insert on public.stage_history for insert to authenticated with check
 (changed_by=auth.uid() and public.current_company_can_write() and exists(select 1 from public.project_stages s where s.id=project_stage_id and public.has_project_access(s.project_id)));
drop policy if exists photos_insert on public.photos;
create policy photos_insert on public.photos for insert to authenticated with check
 (uploaded_by=auth.uid() and public.has_project_access(project_id)
  and public.current_user_role() in ('gc','foreman','worker') and public.current_company_can_write());
drop policy if exists photos_delete on public.photos;
create policy photos_delete on public.photos for delete to authenticated using
 (public.current_company_can_write() and (public.current_user_role()='gc' or uploaded_by=auth.uid()));
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated with check
 (created_by=auth.uid() and public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman') and public.current_company_can_write());
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated using
 (public.has_project_access(project_id) and public.current_company_can_write() and (public.current_user_role() in ('gc','foreman') or assigned_to=auth.uid())) with check
 (public.has_project_access(project_id) and public.current_company_can_write());
drop policy if exists issues_insert on public.issues;
create policy issues_insert on public.issues for insert to authenticated with check
 (created_by=auth.uid() and public.has_project_access(project_id) and public.current_company_can_write());
drop policy if exists issues_update on public.issues;
create policy issues_update on public.issues for update to authenticated using
 (public.has_project_access(project_id) and public.current_company_can_write() and public.current_user_role() in ('gc','foreman')) with check
 (public.has_project_access(project_id) and public.current_company_can_write());

-- Update the service-only worker reservation RPC so day-31 requests are rejected before object storage writes.
create or replace function public.reserve_worker_link_report_upload(p_token text, p_client_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare
  v_link public.worker_links%rowtype;
  v_reservation public.worker_report_upload_reservations%rowtype;
  v_report public.stage_reports%rowtype;
  v_company_id uuid;
  v_count integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  select * into v_link from public.worker_links wl
    where wl.token_hash=encode(digest(p_token,'sha256'),'hex') and wl.revoked_at is null and wl.expires_at>now()
    for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  select p.company_id into v_company_id from public.projects p where p.id=v_link.project_id;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  select * into v_report from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.client_request_id=p_client_request_id;
  if found then return jsonb_build_object('reserved',false,'report_id',v_report.id,'status',v_report.status,'duplicate_request',true); end if;
  select * into v_reservation from public.worker_report_upload_reservations r
    where r.worker_link_id=v_link.id and r.client_request_id=p_client_request_id for update;
  if found then
    if v_reservation.report_id is not null then
      select * into v_report from public.stage_reports where id=v_reservation.report_id;
      return jsonb_build_object('reserved',false,'report_id',v_report.id,'status',v_report.status,'duplicate_request',true);
    end if;
    if v_reservation.lease_expires_at>now() then raise exception 'worker_link_upload_in_progress'; end if;
  end if;
  select
    (select count(*) from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour')
    +(select count(*) from public.worker_report_upload_reservations r where r.worker_link_id=v_link.id and r.report_id is null
      and r.created_at>now()-interval '1 hour' and r.lease_expires_at>now()) into v_count;
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if v_reservation.id is null then
    insert into public.worker_report_upload_reservations(worker_link_id,client_request_id) values(v_link.id,p_client_request_id);
  else
    update public.worker_report_upload_reservations set created_at=now(),lease_expires_at=now()+interval '10 minutes' where id=v_reservation.id;
  end if;
  return jsonb_build_object('reserved',true,'report_id',null,'duplicate_request',false);
end $$;
revoke all on function public.reserve_worker_link_report_upload(text,uuid) from public,anon,authenticated;
grant execute on function public.reserve_worker_link_report_upload(text,uuid) to service_role;

create or replace function public.billing_account_status()
returns jsonb language plpgsql stable security definer set search_path=public,storage as $$
declare v_company uuid; v_ends timestamptz; v_payment text; v_state text; v_days integer;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  v_company:=public.current_user_company_id();
  select c.trial_ends_at,c.payment_status into v_ends,v_payment from public.companies c where c.id=v_company;
  if not found then raise exception 'forbidden'; end if;
  v_state:=case when v_payment='active' then 'active' when v_ends>now() then 'trial' else 'read_only' end;
  v_days:=case when v_state='trial' then greatest(0,ceil(extract(epoch from (v_ends-now()))/86400)::integer) else 0 end;
  return jsonb_build_object('status',v_state,'days_remaining',v_days,'trial_ends_at',v_ends,
    'payment_status',v_payment,'object_limit',10,'storage_limit_bytes',50::bigint*1024*1024*1024,
    'storage_used_bytes',public.company_storage_used(v_company));
end $$;
revoke all on function public.billing_account_status() from public,anon;
grant execute on function public.billing_account_status() to authenticated;

create or replace function public._billing_month_total(p_company_id uuid,p_as_of_date date)
returns jsonb language sql stable security definer set search_path=public as $$
  with days as (
    select d::date bill_day from generate_series(date_trunc('month',p_as_of_date)::date,p_as_of_date,interval '1 day') d
  ), active_days as (
    select p.id project_id,p.name,p.status,d.bill_day
    from public.projects p cross join days d
    where p.company_id=p_company_id and exists(
      select 1 from public.project_billing_periods bp where bp.project_id=p.id
        and bp.started_at<((d.bill_day+interval '1 day') at time zone 'Europe/Tallinn')
        and coalesce(bp.ended_at,((d.bill_day+interval '1 day') at time zone 'Europe/Tallinn'))>
          (d.bill_day::timestamp at time zone 'Europe/Tallinn'))
  ), lines as (
    select project_id,name,status,count(*)::integer active_days,
      (count(*)::numeric*29/30) raw_amount from active_days group by project_id,name,status
  ), daily as (
    select bill_day,count(*)::integer object_count from active_days group by bill_day
  ), daily_amount as (
    select coalesce(sum(case when object_count>=4 then least(object_count::numeric*29/30,99::numeric/30)
      else object_count::numeric*29/30 end),0) amount from daily
  ), totals as (
    select (select coalesce(sum(raw_amount),0) from lines) raw_total,
      least((select amount from daily_amount),99::numeric*
        (extract(day from p_as_of_date)::integer)/
        extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day'))) amount
  )
  select jsonb_build_object('as_of_date',p_as_of_date,'currency','EUR','vat','extra',
    'raw_amount',round(t.raw_total,2),'amount',round(t.amount,2),
    'cap_applied',t.amount<t.raw_total,
    'objects',coalesce((select jsonb_agg(jsonb_build_object('project_id',l.project_id,'name',l.name,
      'status',l.status,'active_days',l.active_days,'raw_amount',round(l.raw_amount,2),
      'amount',round(case when t.raw_total=0 then 0 else l.raw_amount*t.amount/t.raw_total end,2)) order by l.name)
      from lines l),'[]'::jsonb)) from totals t
$$;
revoke all on function public._billing_month_total(uuid,date) from public,anon,authenticated;
grant execute on function public._billing_month_total(uuid,date) to service_role;

create or replace function public.billing_current_month()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_company uuid;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  v_company:=public.current_user_company_id();
  return public._billing_month_total(v_company,(now() at time zone 'Europe/Tallinn')::date);
end $$;
revoke all on function public.billing_current_month() from public,anon;
grant execute on function public.billing_current_month() to authenticated;

create or replace function public.billing_projects()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_company uuid; v_result jsonb;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  v_company:=public.current_user_company_id();
  select jsonb_build_object('active',coalesce(jsonb_agg(jsonb_build_object('project_id',p.id,'name',p.name,'status',p.status)
      order by p.name) filter(where p.status='active'),'[]'::jsonb),
    'paused',coalesce(jsonb_agg(jsonb_build_object('project_id',p.id,'name',p.name,'status',p.status)
      order by p.name) filter(where p.status='paused'),'[]'::jsonb)) into v_result
  from public.projects p where p.company_id=v_company and p.status in ('active','paused');
  return v_result;
end $$;
revoke all on function public.billing_projects() from public,anon;
grant execute on function public.billing_projects() to authenticated;

create or replace function public.pause_project(p_project_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.projects p where p.id=p_project_id and p.company_id=public.current_user_company_id()) then raise exception 'project_not_found'; end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  update public.projects set status='paused' where id=p_project_id and status='active';
  return found;
end $$;
revoke all on function public.pause_project(uuid) from public,anon;
grant execute on function public.pause_project(uuid) to authenticated;

create or replace function public.resume_project(p_project_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.projects p where p.id=p_project_id and p.company_id=public.current_user_company_id()) then raise exception 'project_not_found'; end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  update public.projects set status='active' where id=p_project_id and status='paused';
  return found;
end $$;
revoke all on function public.resume_project(uuid) from public,anon;
grant execute on function public.resume_project(uuid) to authenticated;

notify pgrst,'reload schema';
