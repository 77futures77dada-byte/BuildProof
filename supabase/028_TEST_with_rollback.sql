-- Prerequisite: preceding numbered migration. No persistent changes.
begin;
-- C12: project-local stage names and arbitrary sets without changing global templates.
alter table public.project_stages add column if not exists custom_name text;
alter table public.project_stages add column if not exists custom_sort_order integer not null default 0;
alter table public.project_stages alter column stage_template_id drop not null;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='project_stages_name_check' and conrelid='public.project_stages'::regclass) then
    alter table public.project_stages add constraint project_stages_name_check check
      ((stage_template_id is not null or nullif(btrim(custom_name),'') is not null) and length(custom_name)<=120);
  end if;
end $$;
create or replace function public.edit_project_stage(p_stage_id uuid,p_name text default null,p_remove boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare v_project uuid;
begin
  select project_id into v_project from public.project_stages where id=p_stage_id for update;
  if public.current_user_role() is distinct from 'gc' or not coalesce(public.has_project_access(v_project),false) then raise exception 'forbidden'; end if;
  if p_remove then
    if exists(select 1 from public.stage_reports where project_stage_id=p_stage_id)
      or exists(select 1 from public.stage_history where project_stage_id=p_stage_id)
      or exists(select 1 from public.photos where project_stage_id=p_stage_id)
      or exists(select 1 from public.tasks where project_stage_id=p_stage_id) then raise exception 'stage_has_activity'; end if;
    delete from public.project_stages where id=p_stage_id;
  else
    if p_name is null or length(btrim(p_name)) not between 1 and 120 then raise exception 'invalid_stage_name'; end if;
    update public.project_stages set custom_name=btrim(p_name) where id=p_stage_id;
  end if;
end $$;
revoke all on function public.edit_project_stage(uuid,text,boolean) from public,anon;
grant execute on function public.edit_project_stage(uuid,text,boolean) to authenticated;
create or replace function public.create_project_custom_stages(p_company_id uuid,p_name text,p_stages text[],p_address text default null,p_deadline date default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_project uuid;
begin
  if p_stages is null or cardinality(p_stages) not between 1 and 50
    or exists(select 1 from unnest(p_stages) n where n is null or length(btrim(n)) not between 1 and 120) then
    raise exception 'invalid_stages';
  end if;
  v_project:=public.create_project_with_stages(p_company_id,p_name,p_address,p_deadline,null);
  delete from public.project_stages where project_id=v_project;
  insert into public.project_stages(project_id,custom_name,custom_sort_order) select v_project,btrim(n),ord::integer from unnest(p_stages) with ordinality as names(n,ord);
  return v_project;
end $$;
revoke all on function public.create_project_custom_stages(uuid,text,text[],text,date) from public,anon;
grant execute on function public.create_project_custom_stages(uuid,text,text[],text,date) to authenticated;

create or replace function public.client_project_view(p_token text default null,p_project_id uuid default null,p_owner_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_project_id uuid; v_company_id uuid; v_owner_email text; v_link public.client_links%rowtype; v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_owner_id is not null then
    select p.id,p.company_id,u.email into v_project_id,v_company_id,v_owner_email from public.projects p
      join public.profiles owner_profile on owner_profile.company_id=p.company_id and owner_profile.id=p_owner_id and owner_profile.role='gc'
      join auth.users u on u.id=owner_profile.id where p.id=p_project_id;
    if v_project_id is null or v_owner_email is null then raise exception 'forbidden'; end if;
    perform public.assert_company_email(v_company_id,v_owner_email);
  else
    update public.client_links cl set last_used_at=now()
      where cl.token_hash=encode(digest(p_token,'sha256'),'hex') and cl.revoked_at is null and cl.expires_at>now()
      returning cl.* into v_link;
    if not found then raise exception 'invalid_client_link'; end if;
    v_project_id:=v_link.project_id;
  end if;
  select jsonb_build_object('project_id',p.id,'project_name',p.name,
    'disclaimer','client.disclaimer.percentNotPayment',
    'overall_confirmed_percent',(select round(sum(ps.weight::numeric*latest.confirmed_percent)/nullif(sum(ps.weight),0))::integer
      from public.project_stages ps
      join public.project_stage_client_visibility vis on vis.project_stage_id=ps.id and vis.project_id=p.id and vis.visible
      join lateral (select r.confirmed_percent from public.stage_reports r
        where r.project_stage_id=ps.id and r.project_id=p.id and r.status='confirmed'
        order by r.created_at desc,r.id desc limit 1) latest on true),
    'last_confirmed_at',(select max(sr.created_at) from public.stage_reports sr
      join public.project_stage_client_visibility vis on vis.project_stage_id=sr.project_stage_id and vis.project_id=p.id and vis.visible
      where sr.project_id=p.id and sr.status='confirmed'),
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',coalesce(ps.custom_name,st.name),'confirmed_percent',sr.confirmed_percent,'updated_at',sr.created_at,'review_code',sr.review_note,
      'photos',case when visibility.photos_visible then coalesce((
        select jsonb_agg(jsonb_build_object('path',ph.storage_path,'taken_at',sr.taken_at)) from public.photos ph
        where ph.report_id=sr.id and ph.project_id=p.id
          and split_part(ph.storage_path,'/',1)=p.id::text and ph.storage_path !~ '(^|/)\.\.(/|$)'
      ),'[]'::jsonb) else '[]'::jsonb end
    ) order by coalesce(st.sort_order,ps.custom_sort_order),ps.id)
    from public.project_stages ps left join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id
      and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.created_at,report.review_note,report.taken_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.created_at desc,report.id desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;

create or replace function public.worker_link_stages(p_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_project public.projects%rowtype; v_stages jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  perform public.assert_worker_link_active(p_token);
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select * into v_project from public.projects where id=v_link.project_id;
  if not found then raise exception 'project_not_found'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',ps.id,'name',coalesce(ps.custom_name,st.name),'progress_percent',ps.progress_percent)
    order by coalesce(st.sort_order,ps.custom_sort_order),ps.id),'[]'::jsonb) into v_stages
  from public.project_stages ps left join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_link.project_id;
  return jsonb_build_object('project_id',v_link.project_id,'project_name',v_project.name,
    'project_status',v_project.status,'company_can_write',public.company_can_write(v_project.company_id),
    'company_read_only',not public.company_can_write(v_project.company_id),
    'expires_at',v_link.expires_at,'worker_name',v_link.display_name,'stages',v_stages);
end $$;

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
      'stages',coalesce((select jsonb_agg(to_jsonb(ps)||jsonb_build_object('stage_name',coalesce(ps.custom_name,st.name)) order by coalesce(st.sort_order,ps.custom_sort_order),ps.id)
        from public.project_stages ps left join public.stage_templates st on st.id=ps.stage_template_id where ps.project_id=p.id),'[]'::jsonb),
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

create or replace function public.pending_report_queue()
returns table(
  report_id uuid, project_id uuid, project_name text, stage_id uuid, stage_name text,
  submitted_at timestamptz, age_hours integer, escalation text, foreman_due_at timestamptz,
  owner_due_at timestamptz, worker_display_name text
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or v_role not in ('gc','foreman') or v_company is null then raise exception 'forbidden'; end if;
  return query
  select sr.id,p.id,p.name,ps.id,coalesce(ps.custom_name,st.name),sr.uploaded_at,
    greatest(0,floor(extract(epoch from (now()-sr.uploaded_at))/3600))::integer,
    case when sr.uploaded_at<=now()-interval '48 hours' then 'owner'
      when sr.uploaded_at<=now()-interval '24 hours' then 'foreman' else 'none' end,
    sr.uploaded_at+interval '24 hours',sr.uploaded_at+interval '48 hours',wl.display_name
  from public.stage_reports sr
  join public.projects p on p.id=sr.project_id
  join public.project_stages ps on ps.id=sr.project_stage_id and ps.project_id=p.id
  left join public.stage_templates st on st.id=ps.stage_template_id
  left join public.worker_links wl on wl.id=sr.worker_link_id
  where sr.status='pending' and p.company_id=v_company
    and (v_role='gc' or public.has_project_access(p.id))
  order by sr.uploaded_at,sr.id;
end $$;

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
    select 'stage',p.id,p.name,ps.id,coalesce(ps.custom_name,st.name),srl.last_at,ps.created_at,p.stale_report_threshold_days,
      coalesce(p.status='paused' or ps.pause_reason is not null or ps.paused_until>=(now() at time zone 'Europe/Tallinn')::date,false),
      ps.pause_reason,ps.paused_until,p.status='active'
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
    a.pause_active,a.pause_reason,a.paused_until
  from aged a
  order by (a.kind='stage'),a.project_name,a.stage_name nulls first;
end $$;
notify pgrst,'reload schema';

create or replace function public.project_activity(p_project_id uuid,p_limit int default 30,p_before timestamptz default null)
returns table(id uuid,kind text,actor_id uuid,actor_name text,stage_name text,title text,detail text,photo_path text,created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with activity as (
    select sr.id,'stage_report'::text kind,sr.reporter_id actor_id,pr.full_name actor_name,coalesce(ps.custom_name,st.name) stage_name,
      coalesce(ps.custom_name,st.name) || ': ' || sr.old_percent || '% → ' || sr.new_percent || '%' title,sr.comment detail,
      (select ph.storage_path from public.photos ph where ph.report_id=sr.id order by ph.uploaded_at,ph.id limit 1) photo_path,sr.created_at
    from public.stage_reports sr join public.profiles pr on pr.id=sr.reporter_id
    join public.project_stages ps on ps.id=sr.project_stage_id left join public.stage_templates st on st.id=ps.stage_template_id
    where sr.project_id=p_project_id
    union all
    select t.id,'task_done',t.assigned_to,pr.full_name,null::text,t.title,null::text,null::text,t.completed_at
    from public.tasks t left join public.profiles pr on pr.id=t.assigned_to
    where t.project_id=p_project_id and t.status='done' and t.completed_at is not null
    union all
    select i.id,'issue_created',i.created_by,pr.full_name,null::text,i.title,i.description,i.photo_path,i.created_at
    from public.issues i left join public.profiles pr on pr.id=i.created_by where i.project_id=p_project_id
    union all
    select ph.id,'photo',ph.uploaded_by,pr.full_name,coalesce(ps.custom_name,st.name),coalesce(ph.caption,'Photo uploaded'),ph.caption,ph.storage_path,ph.uploaded_at
    from public.photos ph left join public.profiles pr on pr.id=ph.uploaded_by
    left join public.project_stages ps on ps.id=ph.project_stage_id left join public.stage_templates st on st.id=ps.stage_template_id
    where ph.project_id=p_project_id and ph.report_id is null
  )
  select a.id,a.kind,a.actor_id,a.actor_name,a.stage_name,a.title,a.detail,a.photo_path,a.created_at
  from activity a where (p_before is null or a.created_at<p_before)
  order by a.created_at desc limit least(coalesce(p_limit,30),100)
$$;

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(7);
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

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"ec000000-0000-4000-8000-000000000003","email":"owner@qa-r1.test"}',true);
select lives_ok($$select public.create_project_custom_stages('ec000000-0000-4000-8000-000000000001','Bathroom',array['Tiles','Plumbing'])$$,'custom set created');
select is((select count(*) from public.project_stages where project_id in(select id from public.projects where name='Bathroom')),2::bigint,'only requested stages exist');
select lives_ok($$select public.edit_project_stage((select ps.id from public.project_stages ps join public.projects p on p.id=ps.project_id where p.name='Bathroom' and ps.custom_name='Tiles'),null,true)$$,'unused custom stage can be removed');
select is((select count(*) from public.project_stages where project_id in(select id from public.projects where name='Bathroom')),1::bigint,'removed stage is excluded from remaining set');
select throws_ok($$select public.edit_project_stage('ec000000-0000-4000-8000-000000000012',null,true)$$,'P0001','stage_has_activity','cannot delete reported stage');
select lives_ok($$select public.edit_project_stage('ec000000-0000-4000-8000-000000000012','Renamed roof',false)$$,'owner can rename');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is(public.client_project_view('qa-client')->'stages'->0->>'name','Renamed roof','client uses local name');

reset role;
select * from finish();

rollback;
