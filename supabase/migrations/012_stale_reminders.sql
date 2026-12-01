-- In-app pending-review and stale-report queues. No email is sent by this migration.
alter table public.projects
  add column stale_report_threshold_days integer not null default 7
    check (stale_report_threshold_days between 1 and 90);

alter table public.project_stages
  add column created_at timestamptz not null default now(),
  add column paused_until date,
  add column pause_reason text check (pause_reason is null or length(btrim(pause_reason))<=300);
-- Historical stage creation time was not stored. Use the object's creation as a conservative age baseline.
update public.project_stages ps set created_at=p.created_at
  from public.projects p where p.id=ps.project_id;

create index stage_reports_reminder_pending_idx on public.stage_reports(project_id,uploaded_at)
  where status='pending';
create index stage_reports_reminder_stage_idx on public.stage_reports(project_stage_id,uploaded_at desc)
  where status in ('accepted','confirmed');

create table public.reminder_email_outbox (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.stage_reports(id) on delete cascade,
  recipient_role text not null check (recipient_role in ('foreman','gc')),
  status text not null default 'waiting_mail' check (status in ('waiting_mail','cancelled')),
  created_at timestamptz not null default now(),
  unique(report_id,recipient_role)
);
alter table public.reminder_email_outbox enable row level security;
revoke all on public.reminder_email_outbox from public,anon,authenticated;
grant select,insert,update on public.reminder_email_outbox to service_role;

create or replace function public.pending_report_queue()
returns table(
  report_id uuid, project_id uuid, project_name text, stage_id uuid, stage_name text,
  submitted_at timestamptz, age_hours integer, escalation text, foreman_due_at timestamptz, owner_due_at timestamptz
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or v_role not in ('gc','foreman') or v_company is null then raise exception 'forbidden'; end if;
  return query
  select sr.id,p.id,p.name,ps.id,st.name,sr.uploaded_at,
    greatest(0,floor(extract(epoch from (now()-sr.uploaded_at))/3600))::integer,
    case when sr.uploaded_at<=now()-interval '48 hours' then 'owner'
      when sr.uploaded_at<=now()-interval '24 hours' then 'foreman' else 'none' end,
    sr.uploaded_at+interval '24 hours',sr.uploaded_at+interval '48 hours'
  from public.stage_reports sr
  join public.projects p on p.id=sr.project_id
  join public.project_stages ps on ps.id=sr.project_stage_id and ps.project_id=p.id
  join public.stage_templates st on st.id=ps.stage_template_id
  where sr.status='pending' and p.company_id=v_company
    and (v_role='gc' or public.has_project_access(p.id))
  order by sr.uploaded_at,sr.id;
end $$;
revoke all on function public.pending_report_queue() from public,anon;
grant execute on function public.pending_report_queue() to authenticated;

create or replace function public.stale_report_queue()
returns table(
  item_type text, project_id uuid, project_name text, stage_id uuid, stage_name text,
  last_report_at timestamptz, days_since_report integer, no_report_yet boolean,
  threshold_days integer, is_stale boolean, freshness text, pause_active boolean, pause_reason text, paused_until date
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or v_role not in ('gc','foreman') or v_company is null then raise exception 'forbidden'; end if;
  return query
  with project_reports as (
    select p.id project_id,max(sr.uploaded_at) last_at
    from public.projects p left join public.stage_reports sr on sr.project_id=p.id and sr.status in ('accepted','confirmed')
    where p.company_id=v_company group by p.id
  ), stage_reports_latest as (
    select ps.id stage_id,max(sr.uploaded_at) last_at
    from public.project_stages ps left join public.stage_reports sr on sr.project_stage_id=ps.id and sr.status in ('accepted','confirmed')
    group by ps.id
  ), items as (
    select 'project'::text kind,p.id project_id,p.name project_name,null::uuid stage_id,null::text stage_name,
      pr.last_at,p.created_at reference_at,p.stale_report_threshold_days threshold,
      (p.status='paused') pause_active,null::text pause_reason,null::date paused_until,p.status='active' reportable
    from public.projects p join project_reports pr on pr.project_id=p.id
    where p.company_id=v_company and p.status<>'completed'
      and (v_role='gc' or public.has_project_access(p.id))
    union all
    select 'stage',p.id,p.name,ps.id,st.name,srl.last_at,ps.created_at,p.stale_report_threshold_days,
      coalesce(p.status='paused' or ps.pause_reason is not null or ps.paused_until>=(now() at time zone 'Europe/Tallinn')::date,false),
      ps.pause_reason,ps.paused_until,p.status='active'
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    join public.stage_templates st on st.id=ps.stage_template_id
    join stage_reports_latest srl on srl.stage_id=ps.id
    where p.company_id=v_company and p.status<>'completed'
      and (v_role='gc' or public.has_project_access(p.id))
  ), aged as (
    select i.*,greatest(0,floor(extract(epoch from (now()-coalesce(i.last_at,i.reference_at)))/86400))::integer age_days,
      i.last_at is null never_reported
    from items i
  )
  select a.kind,a.project_id,a.project_name,a.stage_id,a.stage_name,a.last_at,a.age_days,a.never_reported,
    a.threshold,(a.reportable and not a.pause_active and a.age_days>=a.threshold),
    case when a.age_days<1 then 'today' when a.age_days<=2 then '1_2_days'
      when a.age_days<=6 then '3_6_days' else '7_plus_days' end,
    a.pause_active,a.pause_reason,a.paused_until
  from aged a
  order by (a.kind='stage'),a.project_name,a.stage_name nulls first;
end $$;
revoke all on function public.stale_report_queue() from public,anon;
grant execute on function public.stale_report_queue() to authenticated;

create or replace function public.reminder_badge_counts()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_role public.user_role:=public.current_user_role(); v_pending integer; v_24 integer; v_48 integer; v_stale_projects integer; v_stale_stages integer;
begin
  if auth.uid() is null or v_role not in ('gc','foreman') then raise exception 'forbidden'; end if;
  select count(*)::integer,count(*) filter(where age_hours>=24)::integer,count(*) filter(where age_hours>=48)::integer
    into v_pending,v_24,v_48 from public.pending_report_queue();
  select count(*) filter(where item_type='project' and is_stale)::integer,
    count(*) filter(where item_type='stage' and is_stale)::integer
    into v_stale_projects,v_stale_stages from public.stale_report_queue();
  return jsonb_build_object('role',v_role,'pending_count',v_pending,'pending_24h_count',v_24,'pending_48h_count',v_48,
    'stale_project_count',v_stale_projects,'stale_stage_count',v_stale_stages);
end $$;
revoke all on function public.reminder_badge_counts() from public,anon;
grant execute on function public.reminder_badge_counts() to authenticated;

create or replace function public.set_stale_report_threshold(p_project_id uuid,p_days integer)
returns integer language plpgsql security definer set search_path=public as $$
declare v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role(); v_days integer;
begin
  if auth.uid() is null or v_role<>'gc' then raise exception 'forbidden'; end if;
  if p_days is null or p_days not between 1 and 90 then raise exception 'threshold_out_of_range'; end if;
  update public.projects set stale_report_threshold_days=p_days
    where id=p_project_id and company_id=v_company returning stale_report_threshold_days into v_days;
  if not found then raise exception 'project_not_found'; end if;
  return v_days;
end $$;
revoke all on function public.set_stale_report_threshold(uuid,integer) from public,anon;
grant execute on function public.set_stale_report_threshold(uuid,integer) to authenticated;

-- Service-only seed for a future mail worker. This RPC only records queue rows; it never sends mail.
create or replace function public.refresh_reminder_email_queue()
returns integer language plpgsql security definer set search_path=public as $$
declare v_count integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.reminder_email_outbox o set status='cancelled'
  where o.status='waiting_mail' and not exists(
    select 1 from public.stage_reports sr where sr.id=o.report_id and sr.status='pending'
      and sr.uploaded_at<=now()-case when o.recipient_role='foreman' then interval '24 hours' else interval '48 hours' end);
  insert into public.reminder_email_outbox as existing(report_id,recipient_role,status)
  select sr.id,'foreman','waiting_mail' from public.stage_reports sr
   where sr.status='pending' and sr.uploaded_at<=now()-interval '24 hours'
  union all
  select sr.id,'gc','waiting_mail' from public.stage_reports sr
   where sr.status='pending' and sr.uploaded_at<=now()-interval '48 hours'
  on conflict(report_id,recipient_role) do update set status='waiting_mail'
    where existing.status='cancelled';
  get diagnostics v_count=row_count;
  return v_count;
end $$;
revoke all on function public.refresh_reminder_email_queue() from public,anon,authenticated;
grant execute on function public.refresh_reminder_email_queue() to service_role;

notify pgrst,'reload schema';
