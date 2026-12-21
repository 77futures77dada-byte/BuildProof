-- 031: prerequisite 030 applied. Atomic; safe to reapply. No seeds or backfills.
begin;
-- 031: optional stage deadlines. Apply after 030; no backfill or external work.
alter table public.project_stages add column if not exists due_date date;
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.project_stages'::regclass
    and conname='project_stages_due_date_check') then
    alter table public.project_stages add constraint project_stages_due_date_check
      check (due_date is null or due_date between date '0001-01-01' and date '9999-12-31');
  end if;
end $$;
comment on column public.project_stages.due_date is
  'Optional calendar deadline, inclusive through the end of that day in Europe/Tallinn.';
-- Existing stages_select uses has_project_access (016); keep direct writes closed (001).
alter table public.project_stages enable row level security;
revoke update(due_date),insert(due_date) on public.project_stages from public,anon,authenticated;

-- Internal date calculation. p_at permits deterministic DST/midnight tests; public RPCs use now().
create or replace function public.stage_deadline_overdue_days(
  p_due_date date,p_progress_percent integer,p_project_status text,p_pause_reason text,
  p_paused_until date,p_at timestamptz default now()
) returns integer language sql stable set search_path=public as $$
  select case when p_project_status='active' and p_progress_percent<100
    and p_due_date is not null and p_pause_reason is null
    and (p_paused_until is null or p_paused_until<(p_at at time zone 'Europe/Tallinn')::date)
    then greatest(0,(p_at at time zone 'Europe/Tallinn')::date-p_due_date) else 0 end
$$;
revoke all on function public.stage_deadline_overdue_days(date,integer,text,text,date,timestamptz)
  from public,anon,authenticated;

create or replace function public.set_stage_due_date(p_stage_id uuid,p_due_date date)
returns date language plpgsql security definer set search_path=public as $$
declare v_project uuid; v_status text;
begin
  if auth.uid() is null or not coalesce(public.current_user_role() in ('gc','foreman'),false) then
    raise exception 'forbidden';
  end if;
  -- Check scope before taking locks. Foreign and nonexistent stages have the same error.
  select ps.project_id,p.status into v_project,v_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_stage_id and public.has_project_access(p.id) for update of p,ps;
  if not found then raise exception 'forbidden'; end if;
  if p_due_date is not null and not (p_due_date between date '0001-01-01' and date '9999-12-31') then
    raise exception 'invalid_stage_due_date';
  end if;
  if v_status='completed' then raise exception 'project_completed'; end if;
  -- The existing billing trigger rejects read-only companies and paused projects.
  -- Do not touch progress, stage_history or updated_at: scheduling is not a field report.
  update public.project_stages set due_date=p_due_date where id=p_stage_id;
  return p_due_date;
end $$;
revoke all on function public.set_stage_due_date(uuid,date) from public,anon;
grant execute on function public.set_stage_due_date(uuid,date) to authenticated;

-- TABLE return columns are extended; PostgreSQL requires drop/create. No CASCADE.
-- Existing callers are PL/pgSQL (no catalog dependency on the return row type).
-- Drop our SQL wrapper first so re-applying 031 is safe too.
drop function if exists public.stage_deadline_attention();
drop function if exists public.pending_report_queue();
drop function if exists public.stale_report_queue();

create function public.pending_report_queue()
returns table(
  report_id uuid, project_id uuid, project_name text, stage_id uuid, stage_name text,
  submitted_at timestamptz, age_hours integer, escalation text, foreman_due_at timestamptz,
  owner_due_at timestamptz, worker_display_name text,
  stage_due_date date, stage_overdue_days integer, stage_is_overdue boolean
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or not coalesce(v_role in ('gc','foreman'),false) or v_company is null then raise exception 'forbidden'; end if;
  return query
  select sr.id,p.id,p.name,ps.id,coalesce(ps.custom_name,st.name),sr.uploaded_at,
    greatest(0,floor(extract(epoch from (now()-sr.uploaded_at))/3600))::integer,
    case when sr.uploaded_at<=now()-interval '48 hours' then 'owner'
      when sr.uploaded_at<=now()-interval '24 hours' then 'foreman' else 'none' end,
    sr.uploaded_at+interval '24 hours',sr.uploaded_at+interval '48 hours',wl.display_name,
    ps.due_date,d.overdue_days,d.overdue_days>0
  from public.stage_reports sr
  join public.projects p on p.id=sr.project_id
  join public.project_stages ps on ps.id=sr.project_stage_id and ps.project_id=p.id
  left join public.stage_templates st on st.id=ps.stage_template_id
  left join public.worker_links wl on wl.id=sr.worker_link_id
  cross join lateral (select public.stage_deadline_overdue_days(
    ps.due_date,ps.progress_percent,p.status::text,ps.pause_reason,ps.paused_until) overdue_days) d
  where sr.status='pending' and p.company_id=v_company
    and (v_role='gc' or public.has_project_access(p.id))
  order by sr.uploaded_at,sr.id;
end $$;

create function public.stale_report_queue()
returns table(
  item_type text, project_id uuid, project_name text, stage_id uuid, stage_name text,
  last_report_at timestamptz, days_since_report integer, no_report_yet boolean,
  threshold_days integer, is_stale boolean, freshness text, pause_active boolean, pause_reason text, paused_until date,
  stage_due_date date, stage_overdue_days integer, stage_is_overdue boolean
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or not coalesce(v_role in ('gc','foreman'),false) or v_company is null then raise exception 'forbidden'; end if;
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
      (p.status='paused') pause_active,null::text pause_reason,null::date paused_until,p.status='active' reportable,
      null::date due_date,0::integer overdue_days
    from public.projects p join project_reports pr on pr.project_id=p.id
    where p.company_id=v_company and p.status<>'completed'
      and (v_role='gc' or public.has_project_access(p.id))
    union all
    select 'stage',p.id,p.name,ps.id,coalesce(ps.custom_name,st.name),srl.last_at,ps.created_at,p.stale_report_threshold_days,
      coalesce(p.status='paused' or ps.pause_reason is not null or ps.paused_until>=(now() at time zone 'Europe/Tallinn')::date,false),
      ps.pause_reason,ps.paused_until,p.status='active',ps.due_date,
      public.stage_deadline_overdue_days(ps.due_date,ps.progress_percent,p.status::text,ps.pause_reason,ps.paused_until)
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    left join public.stage_templates st on st.id=ps.stage_template_id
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
    a.pause_active,a.pause_reason,a.paused_until,a.due_date,a.overdue_days,a.overdue_days>0
  from aged a
  order by (a.kind='stage'),a.project_name,a.stage_name nulls first;
end $$;

revoke all on function public.pending_report_queue(),public.stale_report_queue() from public,anon;
grant execute on function public.pending_report_queue(),public.stale_report_queue() to authenticated;

-- Stage rows for the dashboard's "Requires attention". One row per overdue stage,
-- including stages with no pending reports. Read-only firms can still read this.
create function public.stage_deadline_attention()
returns table(project_id uuid,project_name text,stage_id uuid,stage_name text,
  stage_due_date date,stage_overdue_days integer)
language sql stable security invoker set search_path=public as $$
  select q.project_id,q.project_name,q.stage_id,q.stage_name,q.stage_due_date,q.stage_overdue_days
  from public.stale_report_queue() q where q.item_type='stage' and q.stage_is_overdue
  order by q.stage_due_date,q.project_name,q.stage_name,q.stage_id
$$;
revoke all on function public.stage_deadline_attention() from public,anon;
grant execute on function public.stage_deadline_attention() to authenticated;

create or replace function public.reminder_badge_counts()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_role public.user_role:=public.current_user_role(); v_pending integer; v_24 integer; v_48 integer;
  v_stale_projects integer; v_stale_stages integer; v_overdue_stages integer; v_overdue_projects integer;
begin
  if auth.uid() is null or not coalesce(v_role in ('gc','foreman'),false) then raise exception 'forbidden'; end if;
  select count(*)::integer,count(*) filter(where age_hours>=24)::integer,count(*) filter(where age_hours>=48)::integer
    into v_pending,v_24,v_48 from public.pending_report_queue();
  select count(*) filter(where item_type='project' and is_stale)::integer,
    count(*) filter(where item_type='stage' and is_stale)::integer,
    count(*) filter(where item_type='stage' and stage_is_overdue)::integer,
    count(distinct project_id) filter(where item_type='stage' and stage_is_overdue)::integer
    into v_stale_projects,v_stale_stages,v_overdue_stages,v_overdue_projects from public.stale_report_queue();
  return jsonb_build_object('role',v_role,'pending_count',v_pending,'pending_24h_count',v_24,'pending_48h_count',v_48,
    'stale_project_count',v_stale_projects,'stale_stage_count',v_stale_stages,
    'overdue_stage_count',v_overdue_stages,'overdue_stage_project_count',v_overdue_projects);
end $$;
revoke all on function public.reminder_badge_counts() from public,anon;
grant execute on function public.reminder_badge_counts() to authenticated;
notify pgrst,'reload schema';

commit;
