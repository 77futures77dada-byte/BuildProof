-- 031: prerequisite 030 applied. Run this entire file in SQL Editor as postgres.
-- PASS and FAIL both end with an INTENTIONAL SQL exception to roll everything back.
-- Success: "031 PASSED / ПРОШЛО: 77/77". Any other error is NOT a pass.
-- No permanent changes, no Storage/Auth API calls, no passwords.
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

do $qa031$
declare
  v_lines text[];
  v_line text;
  v_ok integer := 0;
  v_bad integer := 0;
  v_plan integer := 0;
  v_detail text := '';
  v_runtime text := null;
begin
  begin
    create temp table _qa031_tap(at timestamptz default clock_timestamp(),line text not null) on commit drop;
    grant insert on pg_temp._qa031_tap to authenticated,anon;
    execute $qa031_body$
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
set local timezone='Pacific/Honolulu';
reset role;
select set_config('request.jwt.claims','{}',true);
insert into pg_temp._qa031_tap(line) select plan(77);

-- Deterministic Tallinn boundaries, independent of the SQL session timezone.

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,null,'2027-01-30 21:59:59+00'),0,'winter due day ends at Tallinn midnight');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,null,'2027-01-30 22:00:00+00'),1,'winter next Tallinn day starts before UTC midnight');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-07-30',50,'active',null,null,'2027-07-30 20:59:59+00'),0,'summer due day still on time');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-07-30',50,'active',null,null,'2027-07-30 21:00:00+00'),1,'summer next day uses DST offset');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-03-27',50,'active',null,null,'2027-03-28 21:00:00+00'),2,'DST spring short day counts as a calendar day');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-10-30',50,'active',null,null,'2027-10-31 22:00:00+00'),2,'DST autumn long day counts as a calendar day');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(null,50,'active',null,null,'2027-01-31 12:00:00+00'),0,'optional deadline has no overdue days');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-01',100,'active',null,null,'2027-01-31 12:00:00+00'),0,'completed stage is not overdue');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'paused',null,null,'2027-01-31 12:00:00+00'),0,'paused project is not actionable');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'active','Waiting',null,'2027-01-31 12:00:00+00'),0,'indefinite stage pause suppresses overdue');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-01',50,'active',null,date '2027-01-31','2027-01-31 12:00:00+00'),0,'paused until date is inclusive');

insert into pg_temp._qa031_tap(line) select is(public.stage_deadline_overdue_days(date '2027-01-30',50,'active',null,date '2027-01-30','2027-01-31 12:00:00+00'),1,'expired dated pause resumes overdue');

insert into public.companies(id,name,payment_status,trial_ends_at) values
 ('ed310000-0000-4000-8000-000000000001','QA 031 A','active',now()+interval '10 days'),
 ('ed310000-0000-4000-8000-000000000002','QA 031 B','active',now()+interval '10 days');

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('ed310000-0000-4000-8000-000000000003','owner@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000004','foreman@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000005','worker@qa031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000006','owner@other031.test',now(),'{}','{}'),
 ('ed310000-0000-4000-8000-000000000007','unassigned@qa031.test',now(),'{}','{}');

insert into public.profiles(id,company_id,role,full_name) values
 ('ed310000-0000-4000-8000-000000000003','ed310000-0000-4000-8000-000000000001','gc','QA 031 gc'),
 ('ed310000-0000-4000-8000-000000000004','ed310000-0000-4000-8000-000000000001','foreman','QA 031 foreman'),
 ('ed310000-0000-4000-8000-000000000005','ed310000-0000-4000-8000-000000000001','worker','QA 031 worker'),
 ('ed310000-0000-4000-8000-000000000006','ed310000-0000-4000-8000-000000000002','gc','QA 031 gc'),
 ('ed310000-0000-4000-8000-000000000007','ed310000-0000-4000-8000-000000000001','foreman','QA 031 foreman');

insert into public.projects(id,company_id,name) values
 ('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000001','QA 031 Assigned'),
 ('ed310000-0000-4000-8000-000000000011','ed310000-0000-4000-8000-000000000001','QA 031 Unassigned'),
 ('ed310000-0000-4000-8000-000000000012','ed310000-0000-4000-8000-000000000002','QA 031 Foreign'),
 ('ed310000-0000-4000-8000-000000000013','ed310000-0000-4000-8000-000000000001','QA 031 Paused'),
 ('ed310000-0000-4000-8000-000000000014','ed310000-0000-4000-8000-000000000001','QA 031 Completed');

insert into public.project_access(project_id,user_id) values ('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000004'),('ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000005');

insert into public.project_stages(id,project_id,custom_name,progress_percent,due_date,pause_reason,paused_until) values
 ('ed310000-0000-4000-8000-000000000020','ed310000-0000-4000-8000-000000000010','Overdue',50,(now() at time zone 'Europe/Tallinn')::date-2,null,null),
 ('ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000010','Due today',50,(now() at time zone 'Europe/Tallinn')::date,null,null),
 ('ed310000-0000-4000-8000-000000000022','ed310000-0000-4000-8000-000000000010','Future',50,(now() at time zone 'Europe/Tallinn')::date+1,null,null),
 ('ed310000-0000-4000-8000-000000000023','ed310000-0000-4000-8000-000000000010','No date',0,null,null,null),
 ('ed310000-0000-4000-8000-000000000024','ed310000-0000-4000-8000-000000000010','Done',100,(now() at time zone 'Europe/Tallinn')::date-2,null,null),
 ('ed310000-0000-4000-8000-000000000025','ed310000-0000-4000-8000-000000000010','Pause reason',50,(now() at time zone 'Europe/Tallinn')::date-2,'Waiting',null),
 ('ed310000-0000-4000-8000-000000000026','ed310000-0000-4000-8000-000000000010','Pause date',50,(now() at time zone 'Europe/Tallinn')::date-2,null,(now() at time zone 'Europe/Tallinn')::date),
 ('ed310000-0000-4000-8000-000000000027','ed310000-0000-4000-8000-000000000010','Pause ended',50,(now() at time zone 'Europe/Tallinn')::date-2,null,(now() at time zone 'Europe/Tallinn')::date-1),
 ('ed310000-0000-4000-8000-000000000028','ed310000-0000-4000-8000-000000000011','Owner only',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000012','Other company',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000013','Paused project',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000031','ed310000-0000-4000-8000-000000000014','Completed project',50,(now() at time zone 'Europe/Tallinn')::date-3,null,null),
 ('ed310000-0000-4000-8000-000000000032','ed310000-0000-4000-8000-000000000010','Fresh report overdue',50,(now() at time zone 'Europe/Tallinn')::date-1,null,null);

insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at) values
 ('ed310000-0000-4000-8000-000000000040','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000003','QA 031 Mart',repeat('3',64),now()+interval '10 days');

insert into public.stage_reports(id,project_id,project_stage_id,reporter_id,worker_link_id,old_percent,new_percent,claimed_percent,previous_confirmed_percent,confirmed_percent,status,uploaded_at) values
 ('ed310000-0000-4000-8000-000000000050','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000020',null,'ed310000-0000-4000-8000-000000000040',0,50,50,0,50,'pending',now()-interval '49 hours'),
 ('ed310000-0000-4000-8000-000000000051','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000020','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000052','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000053','ed310000-0000-4000-8000-000000000011','ed310000-0000-4000-8000-000000000028','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000054','ed310000-0000-4000-8000-000000000012','ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000006',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000055','ed310000-0000-4000-8000-000000000013','ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000056','ed310000-0000-4000-8000-000000000014','ed310000-0000-4000-8000-000000000031','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'pending',now()-interval '1 hours'),
 ('ed310000-0000-4000-8000-000000000057','ed310000-0000-4000-8000-000000000010','ed310000-0000-4000-8000-000000000032','ed310000-0000-4000-8000-000000000003',null,0,50,50,0,50,'accepted',now()-interval '0 hours');

update public.projects set status='paused' where id='ed310000-0000-4000-8000-000000000013';
update public.projects set status='completed' where id='ed310000-0000-4000-8000-000000000014';

-- The SQL Editor bundle reapplies 031 here, with deadlines and pending reports present.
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


insert into pg_temp._qa031_tap(line) select ok((select relrowsecurity from pg_class where oid='public.project_stages'::regclass),'stage table retains RLS');

insert into pg_temp._qa031_tap(line) select ok(not has_column_privilege('authenticated','public.project_stages','due_date','UPDATE'),'direct deadline update privilege remains closed');

insert into pg_temp._qa031_tap(line) select throws_ok($$update public.project_stages set due_date='infinity'::date where id='ed310000-0000-4000-8000-000000000023'$$,'23514','new row for relation "project_stages" violates check constraint "project_stages_due_date_check"','table constraint rejects nonfinite dates');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000003","email":"owner@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),null::date,'deadline is optional');

insert into pg_temp._qa031_tap(line) select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date+5),(now() at time zone 'Europe/Tallinn')::date+5,'owner sets deadline');

insert into pg_temp._qa031_tap(line) select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),(now() at time zone 'Europe/Tallinn')::date+5,'deadline persisted and readable through RLS');

insert into pg_temp._qa031_tap(line) select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',null),null::date,'owner clears deadline');

insert into pg_temp._qa031_tap(line) select is((select progress_percent from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),0,'scheduling does not change progress');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_history where project_stage_id='ed310000-0000-4000-8000-000000000023'),0::bigint,'scheduling does not create field history');

insert into pg_temp._qa031_tap(line) select is((select updated_at=created_at from public.project_stages where id='ed310000-0000-4000-8000-000000000023'),true,'scheduling does not fake a progress timestamp');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023','infinity'::date)$$,'P0001','invalid_stage_due_date','setter rejects infinity');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',date '0001-01-01 BC')$$,'P0001','invalid_stage_due_date','setter rejects BC dates');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000029',null)$$,'P0001','forbidden','owner cannot write foreign company');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000999',null)$$,'P0001','forbidden','missing stage has same error as foreign stage');

insert into pg_temp._qa031_tap(line) select throws_ok($$update public.project_stages set due_date=null where id='ed310000-0000-4000-8000-000000000023'$$,'42501','permission denied for table project_stages','owner cannot bypass RPC');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.project_stages where id='ed310000-0000-4000-8000-000000000029'),0::bigint,'RLS hides foreign deadline');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.pending_report_queue()),6::bigint,'pending queue keeps old rows and excludes foreign company');

insert into pg_temp._qa031_tap(line) select is((select stage_overdue_days from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),2,'pending report carries stage overdue days');

insert into pg_temp._qa031_tap(line) select is((select stage_due_date from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),(now() at time zone 'Europe/Tallinn')::date-2,'pending report carries deadline');

insert into pg_temp._qa031_tap(line) select is((select worker_display_name from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),'QA 031 Mart','worker name survives queue replacement');

insert into pg_temp._qa031_tap(line) select is((select escalation from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000050'),'owner','review escalation stays separate from deadline');

insert into pg_temp._qa031_tap(line) select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000052'),false,'due today is not overdue');

insert into pg_temp._qa031_tap(line) select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000055'),false,'pending paused project does not signal overdue');

insert into pg_temp._qa031_tap(line) select is((select stage_is_overdue from public.pending_report_queue() where report_id='ed310000-0000-4000-8000-000000000056'),false,'pending completed project does not signal overdue');

insert into pg_temp._qa031_tap(line) select is((select stage_name from public.stale_report_queue() where stage_id='ed310000-0000-4000-8000-000000000020'),'Overdue','custom stage names survive stale queue replacement');

insert into pg_temp._qa031_tap(line) select is((select stage_is_overdue and not is_stale from public.stale_report_queue() where stage_id='ed310000-0000-4000-8000-000000000032'),true,'fresh report does not hide an overdue deadline');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stale_report_queue() where item_type='project' and (stage_due_date is not null or stage_is_overdue or stage_overdue_days<>0)),0::bigint,'project rows do not duplicate stage overdue flags');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention()),4::bigint,'attention counts stages once including one with no reports');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention() where stage_id in ('ed310000-0000-4000-8000-000000000021','ed310000-0000-4000-8000-000000000022','ed310000-0000-4000-8000-000000000023','ed310000-0000-4000-8000-000000000024','ed310000-0000-4000-8000-000000000025','ed310000-0000-4000-8000-000000000026','ed310000-0000-4000-8000-000000000029','ed310000-0000-4000-8000-000000000030','ed310000-0000-4000-8000-000000000031')),0::bigint,'future optional done paused and foreign stages excluded');

insert into pg_temp._qa031_tap(line) select is((select stage_overdue_days from public.stage_deadline_attention() where stage_id='ed310000-0000-4000-8000-000000000027'),2,'expired pause reappears in attention');

insert into pg_temp._qa031_tap(line) select is(public.reminder_badge_counts()->>'overdue_stage_count','4','badge counts stages not pending reports');

insert into pg_temp._qa031_tap(line) select is(public.reminder_badge_counts()->>'overdue_stage_project_count','2','badge counts affected projects once');

insert into pg_temp._qa031_tap(line) select is(public.reminder_badge_counts()->>'pending_count','6','existing pending badge preserved');

insert into pg_temp._qa031_tap(line) select is(public.reminder_badge_counts()->>'pending_48h_count','1','existing owner escalation badge preserved');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000030',null)$$,'P0001','project_paused','paused project cannot reschedule');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000031',null)$$,'P0001','project_completed','completed project cannot reschedule');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000004","email":"foreman@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date),(now() at time zone 'Europe/Tallinn')::date,'assigned foreman can set deadline');

insert into pg_temp._qa031_tap(line) select is(public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',null),null::date,'assigned foreman can clear deadline');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000028',null)$$,'P0001','forbidden','foreman cannot change unassigned project');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.project_stages where id='ed310000-0000-4000-8000-000000000028'),0::bigint,'RLS hides unassigned project deadline');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.pending_report_queue()),3::bigint,'foreman pending queue is assigned only');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention()),3::bigint,'foreman attention is assigned only');

insert into pg_temp._qa031_tap(line) select is(public.reminder_badge_counts()->>'overdue_stage_count','3','foreman badge shares scope');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000007","email":"unassigned@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention()),0::bigint,'unassigned foreman sees no attention rows');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','unassigned foreman cannot set deadline');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000005","email":"worker@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000020'),(now() at time zone 'Europe/Tallinn')::date-2,'assigned worker can read stage deadline through RLS');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','worker cannot set deadline');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.pending_report_queue()$$,'P0001','forbidden','worker denied pending_report_queue');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.stale_report_queue()$$,'P0001','forbidden','worker denied stale_report_queue');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.stage_deadline_attention()$$,'P0001','forbidden','worker denied stage_deadline_attention');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.reminder_badge_counts()$$,'P0001','forbidden','worker denied reminder_badge_counts');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000006","email":"owner@other031.test"}',true);

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention()),1::bigint,'other company owner sees only own overdue stage');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','other company cannot change deadline');

reset role;
select set_config('request.jwt.claims','{}',true);

update public.companies set payment_status='trial',trial_ends_at=now()-interval '1 second' where id='ed310000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000003","email":"owner@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','company_read_only','expired trial cannot clear deadline');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.stage_deadline_attention()),4::bigint,'read-only firm retains attention data');

insert into pg_temp._qa031_tap(line) select is((select count(*) from public.pending_report_queue()),6::bigint,'read-only firm retains pending data');

insert into pg_temp._qa031_tap(line) select is((select due_date from public.project_stages where id='ed310000-0000-4000-8000-000000000020'),(now() at time zone 'Europe/Tallinn')::date-2,'rejected write preserves deadline');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000004","email":"foreman@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000023',(now() at time zone 'Europe/Tallinn')::date)$$,'P0001','company_read_only','foreman cannot bypass expired trial');

reset role;
select set_config('request.jwt.claims','{}',true);

set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.pending_report_queue()$$,'42501','permission denied for function pending_report_queue','anonymous denied pending_report_queue');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.stale_report_queue()$$,'42501','permission denied for function stale_report_queue','anonymous denied stale_report_queue');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.stage_deadline_attention()$$,'42501','permission denied for function stage_deadline_attention','anonymous denied stage_deadline_attention');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.reminder_badge_counts()$$,'42501','permission denied for function reminder_badge_counts','anonymous denied reminder_badge_counts');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'42501','permission denied for function set_stage_due_date','anonymous cannot call setter');

reset role;
select set_config('request.jwt.claims','{}',true);

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ed310000-0000-4000-8000-000000000999","email":"missing@qa031.test"}',true);

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.set_stage_due_date('ed310000-0000-4000-8000-000000000020',null)$$,'P0001','forbidden','profileless session denied setter');

insert into pg_temp._qa031_tap(line) select throws_ok($$select public.stage_deadline_attention()$$,'P0001','forbidden','profileless session denied attention');

reset role;
select set_config('request.jwt.claims','{}',true);

insert into pg_temp._qa031_tap(line) select * from finish();

$qa031_body$;
    select array_agg(line order by at) into v_lines from pg_temp._qa031_tap;
    raise exception using errcode='Z0031',message='rollback 031 fixtures';
  exception when others then
    if sqlstate <> 'Z0031' then
      v_runtime := sqlstate || ': ' || sqlerrm;
    end if;
  end;
  -- The subtransaction above restores roles, GUCs and fixtures. Variables survive.
  if v_runtime is not null then
    raise exception '031 FAILED / УПАЛО: runtime error %. Nothing saved (rolled back).',v_runtime;
  end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line = '1..77' then
      v_plan := v_plan + 1;
    end if;
    if v_line ~ '^ok [0-9]+' then
      v_ok := v_ok + 1;
    elsif v_line ~ '^not ok' then
      v_bad := v_bad + 1;
    end if;
    if v_line !~ '^ok [0-9]+' and v_line <> '1..77' then
      v_detail := v_detail || E'\n' || v_line;
    end if;
  end loop;
  if v_plan=1 and v_bad=0 and v_ok=77 and v_detail='' then
    raise exception '031 PASSED / ПРОШЛО: %/77 checks. Nothing saved (rolled back). Run 031_APPLY.sql separately when approved.',v_ok;
  else
    raise exception '031 FAILED / УПАЛО: % ok, % failed, expected 77, plans %. Nothing saved (rolled back).%',v_ok,v_bad,v_plan,left(v_detail,10000);
  end if;
end $qa031$;
rollback;
