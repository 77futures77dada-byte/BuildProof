-- Disposable verification: apply 015, run pgTAP, restore the 014 schema, then roll back all fixture data.
-- Never run this bundle against production.
begin;
-- 015: finish the backend contract for persona-fixes-b.

-- The contract defines project readiness as a weighted mean. Existing stages get
-- equal weight; a later owner API may let the owner tune these values.
alter table public.project_stages add column weight integer not null default 1
  check (weight > 0);

-- Report reviewers can identify a worker link by its display name. No token data
-- is returned, and SECURITY DEFINER keeps worker_links private to other roles.
drop function public.pending_report_queue();
create function public.pending_report_queue()
returns table(
  report_id uuid, project_id uuid, project_name text, stage_id uuid, stage_name text,
  submitted_at timestamptz, age_hours integer, escalation text, foreman_due_at timestamptz,
  owner_due_at timestamptz, worker_display_name text
) language plpgsql stable security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_company uuid:=public.current_user_company_id(); v_role public.user_role:=public.current_user_role();
begin
  if v_uid is null or v_role not in ('gc','foreman') or v_company is null then raise exception 'forbidden'; end if;
  return query
  select sr.id,p.id,p.name,ps.id,st.name,sr.uploaded_at,
    greatest(0,floor(extract(epoch from (now()-sr.uploaded_at))/3600))::integer,
    case when sr.uploaded_at<=now()-interval '48 hours' then 'owner'
      when sr.uploaded_at<=now()-interval '24 hours' then 'foreman' else 'none' end,
    sr.uploaded_at+interval '24 hours',sr.uploaded_at+interval '48 hours',wl.display_name
  from public.stage_reports sr
  join public.projects p on p.id=sr.project_id
  join public.project_stages ps on ps.id=sr.project_stage_id and ps.project_id=p.id
  join public.stage_templates st on st.id=ps.stage_template_id
  left join public.worker_links wl on wl.id=sr.worker_link_id
  where sr.status='pending' and p.company_id=v_company
    and (v_role='gc' or public.has_project_access(p.id))
  order by sr.uploaded_at,sr.id;
end $$;
revoke all on function public.pending_report_queue() from public,anon;
grant execute on function public.pending_report_queue() to authenticated;

-- Refuse new links where new work is not allowed. The RPCs remain service-role only.
create or replace function public.create_worker_link(
  p_project_id uuid,p_created_by uuid,p_display_name text,p_token_hash text,p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_company uuid; v_id uuid; v_owner_email text; v_project_status public.project_status;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select company_id,status into v_company,v_project_status from public.projects where id=p_project_id;
  if not found then raise exception 'project_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if not public.company_can_write(v_company) then raise exception 'company_read_only'; end if;
  select u.email into v_owner_email from public.profiles pr join auth.users u on u.id=pr.id
    where pr.id=p_created_by and pr.role='gc' and pr.company_id=v_company;
  if v_owner_email is null then raise exception 'forbidden'; end if;
  perform public.assert_company_email(v_company,v_owner_email);
  if length(btrim(p_display_name)) not between 1 and 80 then raise exception 'invalid_display_name'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_token_hash'; end if;
  if p_expires_at<=now() or p_expires_at>now()+interval '90 days' then raise exception 'invalid_expiry'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,0));
  if (select count(*) from public.worker_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=100 then
    raise exception 'worker_link_limit';
  end if;
  insert into public.worker_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_worker_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_worker_link(uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.create_client_link(
  p_project_id uuid,p_created_by uuid,p_display_name text,p_token_hash text,p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_company uuid; v_owner_email text; v_id uuid; v_project_status public.project_status;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select company_id,status into v_company,v_project_status from public.projects where id=p_project_id;
  if not found then raise exception 'project_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if not public.company_can_write(v_company) then raise exception 'company_read_only'; end if;
  select u.email into v_owner_email from public.profiles pr join auth.users u on u.id=pr.id
    where pr.id=p_created_by and pr.role='gc' and pr.company_id=v_company;
  if v_owner_email is null then raise exception 'forbidden'; end if;
  perform public.assert_company_email(v_company,v_owner_email);
  if length(btrim(p_display_name)) not between 1 and 80 then raise exception 'invalid_display_name'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_token_hash'; end if;
  if p_expires_at<=now() or p_expires_at>now()+interval '90 days' then raise exception 'invalid_expiry'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,0));
  if (select count(*) from public.client_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=50 then
    raise exception 'client_link_limit';
  end if;
  insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_client_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_client_link(uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.worker_link_stages(p_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_project public.projects%rowtype; v_stages jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select * into v_project from public.projects where id=v_link.project_id;
  if not found then raise exception 'project_not_found'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',ps.id,'name',st.name,'progress_percent',ps.progress_percent)
    order by st.sort_order),'[]'::jsonb) into v_stages
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_link.project_id;
  return jsonb_build_object('project_id',v_link.project_id,'project_name',v_project.name,
    'project_status',v_project.status,'company_read_only',not public.company_can_write(v_project.company_id),
    'expires_at',v_link.expires_at,'worker_name',v_link.display_name,'stages',v_stages);
end $$;
revoke all on function public.worker_link_stages(text) from public,anon,authenticated;
grant execute on function public.worker_link_stages(text) to service_role;

-- Only aggregate values for all stages cross the client boundary. Hidden stage
-- names, percentages, weights, and report data are never returned.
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
    'overall_confirmed_percent',(select round(sum(ps.weight::numeric*ps.progress_percent)/nullif(sum(ps.weight::numeric),0))::integer
      from public.project_stages ps where ps.project_id=p.id),
    'last_confirmed_at',(select max(coalesce(sr.reviewed_at,sr.created_at)) from public.stage_reports sr
      where sr.project_id=p.id and sr.status='confirmed'),
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',st.name,'confirmed_percent',sr.confirmed_percent,'updated_at',sr.reviewed_at,
      'photos',case when visibility.photos_visible then coalesce((
        select jsonb_agg(jsonb_build_object('path',ph.storage_path)) from public.photos ph
        where ph.report_id=sr.id and ph.project_id=p.id
          and split_part(ph.storage_path,'/',1)=p.id::text and ph.storage_path !~ '(^|/)\.\.(/|$)'
      ),'[]'::jsonb) else '[]'::jsonb end
    ) order by st.sort_order)
    from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id
      and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.reviewed_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.reviewed_at desc nulls last,report.created_at desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;
revoke all on function public.client_project_view(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.client_project_view(text,uuid,uuid) to service_role;

-- A worker may retry a request from a replacement link for the same project.
-- The UUID remains globally unique: use it only for retries of one logical
-- report. Reuse from another project returns a stable conflict, never other data.
create or replace function public.reserve_worker_link_report_upload(p_token text,p_client_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare
  v_link public.worker_links%rowtype; v_reservation public.worker_report_upload_reservations%rowtype;
  v_report public.stage_reports%rowtype; v_company_id uuid; v_project_status public.project_status;
  v_count integer; v_reservation_found boolean:=false;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  select * into v_link from public.worker_links wl
    where wl.token_hash=encode(digest(p_token,'sha256'),'hex') and wl.revoked_at is null and wl.expires_at>now()
    for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_client_request_id::text,0));
  select * into v_report from public.stage_reports sr where sr.client_request_id=p_client_request_id;
  if found then
    if v_report.project_id<>v_link.project_id then raise exception 'client_request_id_conflict'; end if;
    return jsonb_build_object('reserved',false,'report_id',v_report.id,'status',v_report.status,'duplicate_request',true);
  end if;
  select * into v_reservation from public.worker_report_upload_reservations r
    where r.worker_link_id=v_link.id and r.client_request_id=p_client_request_id for update;
  v_reservation_found:=found;
  if v_reservation_found and v_reservation.report_id is not null then
    select * into v_report from public.stage_reports where id=v_reservation.report_id;
    if found then return jsonb_build_object('reserved',false,'report_id',v_report.id,'status',v_report.status,'duplicate_request',true); end if;
  end if;
  select p.company_id,p.status into v_company_id,v_project_status from public.projects p where p.id=v_link.project_id;
  if not found then raise exception 'project_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  if v_reservation_found and v_reservation.lease_expires_at>now() then raise exception 'worker_link_upload_in_progress'; end if;
  select (select count(*) from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour')
    +(select count(*) from public.worker_report_upload_reservations r where r.worker_link_id=v_link.id and r.report_id is null
       and r.created_at>now()-interval '1 hour' and r.lease_expires_at>now()) into v_count;
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if not v_reservation_found then
    insert into public.worker_report_upload_reservations(worker_link_id,client_request_id)
      values(v_link.id,p_client_request_id);
  else
    update public.worker_report_upload_reservations set created_at=now(),lease_expires_at=now()+interval '10 minutes'
      where id=v_reservation.id;
  end if;
  return jsonb_build_object('reserved',true,'report_id',null,'duplicate_request',false);
end $$;
revoke all on function public.reserve_worker_link_report_upload(text,uuid) from public,anon,authenticated;
grant execute on function public.reserve_worker_link_report_upload(text,uuid) to service_role;

create or replace function public.submit_worker_link_report(
  p_token text,p_stage_id uuid,p_claimed_percent integer,p_taken_at timestamptz,p_device_time timestamptz,
  p_photo_paths text[],p_content_hash text,p_client_request_id uuid,p_decrease_reason text default null
) returns jsonb language plpgsql security definer set search_path=public,extensions,storage as $$
declare
  v_link public.worker_links%rowtype; v_existing public.stage_reports%rowtype;
  v_project_id uuid; v_old integer; v_confirmed integer; v_threshold integer;
  v_project_status public.project_status; v_status text; v_report_id uuid; v_duplicate uuid; v_count integer;
  v_paths text[]:=coalesce(p_photo_paths,'{}'::text[]);
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select * into v_link from public.worker_links wl
    where wl.token_hash=encode(digest(p_token,'sha256'),'hex') and wl.revoked_at is null and wl.expires_at>now()
    for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_client_request_id::text,0));
  select * into v_existing from public.stage_reports sr where sr.client_request_id=p_client_request_id;
  if found then
    if v_existing.project_id<>v_link.project_id then raise exception 'client_request_id_conflict'; end if;
    return jsonb_build_object('report_id',v_existing.id,'status',v_existing.status,
      'duplicate_of',v_existing.duplicate_of,'duplicate_request',true);
  end if;
  if p_claimed_percent is null or p_claimed_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  if p_device_time is null then raise exception 'device_time_required'; end if;
  if cardinality(v_paths)<1 or cardinality(v_paths)>5 then raise exception 'invalid_photo_count'; end if;
  if p_content_hash is not null and p_content_hash !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_content_hash'; end if;
  if exists(select 1 from unnest(v_paths) path where path is null
      or path !~ ('^'||v_link.project_id::text||'/worker-links/'||v_link.id::text||'/.+')
      or path ~ '(^|/)\.\.(/|$)') then raise exception 'invalid_photo_path'; end if;
  if exists(select 1 from unnest(v_paths) path where not exists(
      select 1 from storage.objects o where o.bucket_id='project-photos' and o.name=path)) then
    raise exception 'photo_object_not_found';
  end if;
  if exists(select 1 from unnest(v_paths) path group by path having count(*)>1) then raise exception 'duplicate_photo_path'; end if;
  select ps.project_id,ps.progress_percent,p.review_threshold,p.status
    into v_project_id,v_old,v_threshold,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_stage_id and ps.project_id=v_link.project_id for update of ps;
  if not found then raise exception 'stage_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if not public.company_can_write((select p.company_id from public.projects p where p.id=v_project_id)) then
    raise exception 'company_read_only';
  end if;
  select coalesce(sr.confirmed_percent,sr.new_percent) into v_confirmed
    from public.stage_reports sr where sr.project_stage_id=p_stage_id and sr.status='confirmed'
    order by sr.reviewed_at desc nulls last,sr.created_at desc,sr.id desc limit 1;
  if v_confirmed is null then
    select sr.previous_confirmed_percent into v_confirmed from public.stage_reports sr
      where sr.project_stage_id=p_stage_id and sr.previous_confirmed_percent is not null
      order by sr.created_at,sr.id limit 1;
  end if;
  v_confirmed:=coalesce(v_confirmed,v_old);
  select r.report_id into v_report_id from public.worker_report_upload_reservations r
    where r.worker_link_id=v_link.id and r.client_request_id=p_client_request_id
      and r.report_id is null and r.lease_expires_at>now() for update;
  if not found then raise exception 'worker_link_upload_not_reserved'; end if;
  select count(*) into v_count from public.stage_reports sr
    where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour';
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if p_claimed_percent<v_old and (p_decrease_reason is null or p_decrease_reason not in ('rework','count_error','demolition')) then
    raise exception 'decrease_reason_required';
  end if;
  if p_claimed_percent>=v_old and p_decrease_reason is not null then raise exception 'invalid_decrease_reason'; end if;
  v_status:=case when abs(p_claimed_percent-v_confirmed)>v_threshold then 'pending' else 'accepted' end;
  select sr.id into v_duplicate from public.stage_reports sr where sr.project_id=v_project_id
    and sr.content_hash=p_content_hash and p_content_hash is not null limit 1;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,
    claimed_percent,previous_confirmed_percent,status,confirmed_percent,taken_at,device_time,uploaded_at,content_hash,
    duplicate_of,client_request_id,decrease_reason)
  values(p_stage_id,v_project_id,null,v_link.id,v_old,p_claimed_percent,p_claimed_percent,v_confirmed,v_status,
    case when v_status='accepted' then p_claimed_percent else v_confirmed end,p_taken_at,p_device_time,now(),p_content_hash,
    v_duplicate,p_client_request_id,p_decrease_reason) returning id into v_report_id;
  update public.worker_report_upload_reservations set report_id=v_report_id
    where worker_link_id=v_link.id and client_request_id=p_client_request_id;
  if v_status='accepted' and p_claimed_percent is distinct from v_old then
    update public.project_stages set progress_percent=p_claimed_percent,updated_at=now() where id=p_stage_id;
    insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id,reason)
      values(p_stage_id,v_old,p_claimed_percent,null,v_report_id,p_decrease_reason);
  end if;
  insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
    select v_project_id,p_stage_id,path,null,v_report_id from unnest(v_paths) path;
  update public.worker_links set last_used_at=now() where id=v_link.id;
  return jsonb_build_object('report_id',v_report_id,'status',v_status,'duplicate_of',v_duplicate,'duplicate_request',false);
end $$;
revoke all on function public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text) from public,anon,authenticated;
grant execute on function public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text) to service_role;

notify pgrst,'reload schema';

-- Run fixture writes as postgres. The foreman assertion calls only the scoped
-- queue RPC and never queries storage.objects. This test performs no Storage DELETE.
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(19);

insert into public.companies(id,name,trial_ends_at,payment_status) values
 ('90000000-0000-4000-8000-000000000001','015 Firm A',now()+interval '30 days','trial'),
 ('90000000-0000-4000-8000-000000000002','015 Firm B',now()-interval '1 day','trial');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('91000000-0000-4000-8000-000000000001','authenticated','authenticated','owner@hardening015.test','',now(),'{}','{}',now(),now()),
 ('91000000-0000-4000-8000-000000000002','authenticated','authenticated','foreman@hardening015.test','',now(),'{}','{}',now(),now()),
 ('91000000-0000-4000-8000-000000000003','authenticated','authenticated','owner@other015.test','',now(),'{}','{}',now(),now());
insert into public.profiles(id,company_id,full_name,role) values
 ('91000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','Owner A','gc'),
 ('91000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','Foreman A','foreman'),
 ('91000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000002','Owner B','gc');
insert into public.projects(id,company_id,name,status) values
 ('92000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','015 Project A','active'),
 ('92000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000002','015 Project B','active'),
 ('92000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000001','015 Paused','paused'),
 ('92000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000001','015 Completed','completed'),
 ('92000000-0000-4000-8000-000000000005','90000000-0000-4000-8000-000000000002','015 Read Only','active');
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select '93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',id,50 from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select '93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001',id,100 from public.stage_templates where sort_order=2;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000003',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000005','92000000-0000-4000-8000-000000000004',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '93000000-0000-4000-8000-000000000006','92000000-0000-4000-8000-000000000005',id from public.stage_templates where sort_order=1;
update public.project_stages set weight=1 where id='93000000-0000-4000-8000-000000000001';
update public.project_stages set weight=3 where id='93000000-0000-4000-8000-000000000002';
insert into public.project_access(project_id,user_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002');
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('94000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Worker Old Link',encode(digest('worker-015-old','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','Worker New Link',encode(digest('worker-015-new','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002','Other Project Link',encode(digest('worker-015-other','sha256'),'hex'),'91000000-0000-4000-8000-000000000003',now()+interval '10 days'),
 ('94000000-0000-4000-8000-000000000004','92000000-0000-4000-8000-000000000005','Read Only Link',encode(digest('worker-015-readonly','sha256'),'hex'),'91000000-0000-4000-8000-000000000003',now()+interval '10 days');
insert into public.client_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Client 015',encode(digest('client-015-token','sha256'),'hex'),'91000000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible,updated_by) values
 ('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',true,false,'91000000-0000-4000-8000-000000000001');
insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,
  claimed_percent,previous_confirmed_percent,status,confirmed_percent,reviewed_by,reviewed_at,client_request_id)
values
 ('96000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',0,50,50,0,'confirmed',50,'91000000-0000-4000-8000-000000000001',now()-interval '1 hour'),
 ('96000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,100,100,50,'confirmed',100,'91000000-0000-4000-8000-000000000001',now()-interval '30 minutes'),
 ('96000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,60,60,50,'pending',50,null,null),
 ('96000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000001',50,55,55,50,'accepted',55,null,null,
  '97000000-0000-4000-8000-000000000001'),
 ('96000000-0000-4000-8000-000000000005','93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002',null,'94000000-0000-4000-8000-000000000003',0,10,10,0,'pending',0,null,null,null);
insert into public.worker_report_upload_reservations(worker_link_id,client_request_id,report_id)
 values('94000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000004');

select is((select count(*) from public.project_stages where project_id='92000000-0000-4000-8000-000000000001' and weight=1),1::bigint,
  'pre-existing project stages receive default weight one');
select is((select round(sum(weight::numeric*progress_percent)/sum(weight::numeric))::integer
  from public.project_stages where project_id='92000000-0000-4000-8000-000000000001'),88,
  'weighted readiness fixture is 88 percent across visible and hidden stages');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions,storage',true);
select is((public.client_project_view('client-015-token',null,null)->>'overall_confirmed_percent')::integer,88,
  'client RPC returns only the weighted all-stage aggregate');
select is((public.client_project_view('client-015-token',null,null)->>'last_confirmed_at')::timestamptz,
  (select max(coalesce(reviewed_at,created_at)) from public.stage_reports where project_id='92000000-0000-4000-8000-000000000001' and status='confirmed'),
  'client RPC returns newest confirmed timestamp across all stages');
select is(jsonb_array_length(public.client_project_view('client-015-token',null,null)->'stages'),1,
  'hidden stage does not appear in client detail output');
select is((public.worker_link_stages('worker-015-readonly')->>'company_read_only')::boolean,true,
  'worker stages mark read-only firm before photo capture');
select is((public.worker_link_stages('worker-015-old')->>'company_read_only')::boolean,false,
  'writable firm is reported as not read-only');
select is((select worker_display_name from public.pending_report_queue() where report_id='96000000-0000-4000-8000-000000000003'),
  'Worker Old Link','pending review row includes link display name and no token');

select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000005','91000000-0000-4000-8000-000000000003','Name',repeat('a',64),now()+interval '1 day')$$,
  'P0001','company_read_only','worker-link create rejects a read-only firm');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000005','91000000-0000-4000-8000-000000000003','Name',repeat('b',64),now()+interval '1 day')$$,
  'P0001','company_read_only','client-link create rejects a read-only firm');
select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000001','Name',repeat('c',64),now()+interval '1 day')$$,
  'P0001','project_paused','worker-link create rejects a paused project');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000001','Name',repeat('d',64),now()+interval '1 day')$$,
  'P0001','project_paused','client-link create rejects a paused project');
select throws_ok($$select public.create_worker_link('92000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000001','Name',repeat('e',64),now()+interval '1 day')$$,
  'P0001','project_completed','worker-link create rejects a completed project');
select throws_ok($$select public.create_client_link('92000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000001','Name',repeat('f',64),now()+interval '1 day')$$,
  'P0001','project_completed','client-link create rejects a completed project');
select is((public.reserve_worker_link_report_upload('worker-015-new','97000000-0000-4000-8000-000000000001')->>'report_id')::uuid,
  '96000000-0000-4000-8000-000000000004','replacement link reservation returns same-project report');
select is((public.submit_worker_link_report('worker-015-new',null,null,null,null,array[]::text[],null,
  '97000000-0000-4000-8000-000000000001',null)->>'duplicate_request')::boolean,true,
  'replacement link submission returns duplicate_request before creating a second report');
select throws_ok($$select public.reserve_worker_link_report_upload('worker-015-other','97000000-0000-4000-8000-000000000001')$$,
  'P0001','client_request_id_conflict','global request ID reused on another project returns a safe explicit conflict');
select throws_ok($$select public.submit_worker_link_report('worker-015-other',null,null,null,null,array[]::text[],null,
  '97000000-0000-4000-8000-000000000001',null)$$,
  'P0001','client_request_id_conflict','report RPC never returns a report from another project');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","email":"foreman@hardening015.test","role":"authenticated"}',true);
select is((select count(*) from public.pending_report_queue()),1::bigint,
  'foreman queue is limited to assigned project and does not query foreign Storage');
reset role;

select * from finish();
-- Rollback for 015_persona_backend_tail.sql. Run only after checking application compatibility.

drop function public.pending_report_queue();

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

create or replace function public.create_worker_link(
  p_project_id uuid,p_created_by uuid,p_display_name text,p_token_hash text,p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_company uuid; v_id uuid; v_owner_email text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select company_id into v_company from public.projects where id=p_project_id;
  select u.email into v_owner_email from public.profiles pr join auth.users u on u.id=pr.id
    where pr.id=p_created_by and pr.role='gc' and pr.company_id=v_company;
  if v_company is null or v_owner_email is null then raise exception 'forbidden'; end if;
  perform public.assert_company_email(v_company,v_owner_email);
  if length(btrim(p_display_name)) not between 1 and 80 then raise exception 'invalid_display_name'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_token_hash'; end if;
  if p_expires_at<=now() or p_expires_at>now()+interval '90 days' then raise exception 'invalid_expiry'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,0));
  if (select count(*) from public.worker_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=100 then
    raise exception 'worker_link_limit';
  end if;
  insert into public.worker_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_worker_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_worker_link(uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.create_client_link(
  p_project_id uuid,p_created_by uuid,p_display_name text,p_token_hash text,p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_company uuid; v_owner_email text; v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select company_id into v_company from public.projects where id=p_project_id;
  select u.email into v_owner_email from public.profiles pr join auth.users u on u.id=pr.id
    where pr.id=p_created_by and pr.role='gc' and pr.company_id=v_company;
  if v_company is null or v_owner_email is null then raise exception 'forbidden'; end if;
  perform public.assert_company_email(v_company,v_owner_email);
  if length(btrim(p_display_name)) not between 1 and 80 then raise exception 'invalid_display_name'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_token_hash'; end if;
  if p_expires_at<=now() or p_expires_at>now()+interval '90 days' then raise exception 'invalid_expiry'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,0));
  if (select count(*) from public.client_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=50 then
    raise exception 'client_link_limit';
  end if;
  insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_client_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_client_link(uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.worker_link_stages(p_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_project public.projects%rowtype; v_stages jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select * into v_project from public.projects where id=v_link.project_id;
  if not found then raise exception 'project_not_found'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',ps.id,'name',st.name,'progress_percent',ps.progress_percent)
    order by st.sort_order),'[]'::jsonb) into v_stages
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_link.project_id;
  return jsonb_build_object('project_id',v_link.project_id,'project_name',v_project.name,
    'project_status',v_project.status,'expires_at',v_link.expires_at,'worker_name',v_link.display_name,'stages',v_stages);
end $$;
revoke all on function public.worker_link_stages(text) from public,anon,authenticated;
grant execute on function public.worker_link_stages(text) to service_role;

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
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',st.name,'confirmed_percent',sr.confirmed_percent,'updated_at',sr.reviewed_at,
      'photos',case when visibility.photos_visible then coalesce((
        select jsonb_agg(jsonb_build_object('path',ph.storage_path)) from public.photos ph
        where ph.report_id=sr.id and ph.project_id=p.id
          and split_part(ph.storage_path,'/',1)=p.id::text
          and ph.storage_path !~ '(^|/)\.\.(/|$)'
      ),'[]'::jsonb) else '[]'::jsonb end
    ) order by st.sort_order)
    from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id
      and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.reviewed_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.reviewed_at desc nulls last,report.created_at desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;
revoke all on function public.client_project_view(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.client_project_view(text,uuid,uuid) to service_role;

create or replace function public.submit_worker_link_report(
  p_token text,p_stage_id uuid,p_claimed_percent integer,p_taken_at timestamptz,p_device_time timestamptz,
  p_photo_paths text[],p_content_hash text,p_client_request_id uuid,p_decrease_reason text default null
) returns jsonb language plpgsql security definer set search_path=public,extensions,storage as $$
declare
  v_link public.worker_links%rowtype; v_project_id uuid; v_old integer; v_confirmed integer;
  v_threshold integer; v_project_status public.project_status; v_status text; v_report_id uuid;
  v_duplicate uuid; v_count integer; v_paths text[]:=coalesce(p_photo_paths,'{}'::text[]);
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select * into v_link from public.worker_links wl
    where wl.token_hash=encode(digest(p_token,'sha256'),'hex') and wl.revoked_at is null and wl.expires_at>now()
    for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  select sr.id into v_report_id from public.stage_reports sr
    where sr.worker_link_id=v_link.id and sr.client_request_id=p_client_request_id;
  if v_report_id is not null then return jsonb_build_object('report_id',v_report_id,'duplicate_request',true); end if;
  if p_claimed_percent is null or p_claimed_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  if p_device_time is null then raise exception 'device_time_required'; end if;
  if cardinality(v_paths)<1 or cardinality(v_paths)>5 then raise exception 'invalid_photo_count'; end if;
  if p_content_hash is not null and p_content_hash !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_content_hash'; end if;
  if exists(select 1 from unnest(v_paths) path where path is null
      or path !~ ('^'||v_link.project_id::text||'/worker-links/'||v_link.id::text||'/.+')
      or path ~ '(^|/)\.\.(/|$)') then raise exception 'invalid_photo_path'; end if;
  if exists(select 1 from unnest(v_paths) path where not exists(
      select 1 from storage.objects o where o.bucket_id='project-photos' and o.name=path)) then
    raise exception 'photo_object_not_found';
  end if;
  if exists(select 1 from unnest(v_paths) path group by path having count(*)>1) then raise exception 'duplicate_photo_path'; end if;
  select ps.project_id,ps.progress_percent,p.review_threshold,p.status
    into v_project_id,v_old,v_threshold,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_stage_id and ps.project_id=v_link.project_id for update of ps;
  if not found then raise exception 'stage_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if not public.company_can_write((select p.company_id from public.projects p where p.id=v_project_id)) then
    raise exception 'company_read_only';
  end if;
  select coalesce(sr.confirmed_percent,sr.new_percent) into v_confirmed
    from public.stage_reports sr where sr.project_stage_id=p_stage_id and sr.status='confirmed'
    order by sr.reviewed_at desc nulls last,sr.created_at desc,sr.id desc limit 1;
  if v_confirmed is null then
    select sr.previous_confirmed_percent into v_confirmed from public.stage_reports sr
      where sr.project_stage_id=p_stage_id and sr.previous_confirmed_percent is not null
      order by sr.created_at,sr.id limit 1;
  end if;
  v_confirmed:=coalesce(v_confirmed,v_old);
  select r.report_id into v_report_id from public.worker_report_upload_reservations r
    where r.worker_link_id=v_link.id and r.client_request_id=p_client_request_id
      and r.report_id is null and r.lease_expires_at>now() for update;
  if not found then raise exception 'worker_link_upload_not_reserved'; end if;
  select count(*) into v_count from public.stage_reports sr
    where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour';
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if p_claimed_percent<v_old and (p_decrease_reason is null or p_decrease_reason not in ('rework','count_error','demolition')) then
    raise exception 'decrease_reason_required';
  end if;
  if p_claimed_percent>=v_old and p_decrease_reason is not null then raise exception 'invalid_decrease_reason'; end if;
  v_status:=case when abs(p_claimed_percent-v_confirmed)>v_threshold then 'pending' else 'accepted' end;
  select sr.id into v_duplicate from public.stage_reports sr where sr.project_id=v_project_id
    and sr.content_hash=p_content_hash and p_content_hash is not null limit 1;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,
    claimed_percent,previous_confirmed_percent,status,confirmed_percent,taken_at,device_time,uploaded_at,content_hash,
    duplicate_of,client_request_id,decrease_reason)
  values(p_stage_id,v_project_id,null,v_link.id,v_old,p_claimed_percent,p_claimed_percent,v_confirmed,v_status,
    case when v_status='accepted' then p_claimed_percent else v_confirmed end,p_taken_at,p_device_time,now(),p_content_hash,
    v_duplicate,p_client_request_id,p_decrease_reason) returning id into v_report_id;
  update public.worker_report_upload_reservations set report_id=v_report_id
    where worker_link_id=v_link.id and client_request_id=p_client_request_id;
  if v_status='accepted' and p_claimed_percent is distinct from v_old then
    update public.project_stages set progress_percent=p_claimed_percent,updated_at=now() where id=p_stage_id;
    insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id,reason)
      values(p_stage_id,v_old,p_claimed_percent,null,v_report_id,p_decrease_reason);
  end if;
  insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
    select v_project_id,p_stage_id,path,null,v_report_id from unnest(v_paths) path;
  update public.worker_links set last_used_at=now() where id=v_link.id;
  return jsonb_build_object('report_id',v_report_id,'status',v_status,'duplicate_of',v_duplicate,'duplicate_request',false);
end $$;
revoke all on function public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text) from public,anon,authenticated;
grant execute on function public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text) to service_role;

create or replace function public.reserve_worker_link_report_upload(p_token text,p_client_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_reservation public.worker_report_upload_reservations%rowtype;
  v_report public.stage_reports%rowtype; v_company_id uuid; v_project_status public.project_status; v_count integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  select * into v_link from public.worker_links wl
    where wl.token_hash=encode(digest(p_token,'sha256'),'hex') and wl.revoked_at is null and wl.expires_at>now()
    for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  select * into v_report from public.stage_reports sr
    where sr.worker_link_id=v_link.id and sr.client_request_id=p_client_request_id;
  if found then return jsonb_build_object('reserved',false,'report_id',v_report.id,
    'status',v_report.status,'duplicate_request',true); end if;
  select * into v_reservation from public.worker_report_upload_reservations r
    where r.worker_link_id=v_link.id and r.client_request_id=p_client_request_id for update;
  if found and v_reservation.report_id is not null then
    select * into v_report from public.stage_reports where id=v_reservation.report_id;
    return jsonb_build_object('reserved',false,'report_id',v_report.id,'status',v_report.status,'duplicate_request',true);
  end if;
  select p.company_id,p.status into v_company_id,v_project_status from public.projects p where p.id=v_link.project_id;
  if not found then raise exception 'project_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  if found and v_reservation.lease_expires_at>now() then raise exception 'worker_link_upload_in_progress'; end if;
  select (select count(*) from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour')
    +(select count(*) from public.worker_report_upload_reservations r where r.worker_link_id=v_link.id and r.report_id is null
       and r.created_at>now()-interval '1 hour' and r.lease_expires_at>now()) into v_count;
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if v_reservation.id is null then
    insert into public.worker_report_upload_reservations(worker_link_id,client_request_id)
      values(v_link.id,p_client_request_id);
  else
    update public.worker_report_upload_reservations set created_at=now(),lease_expires_at=now()+interval '10 minutes'
      where id=v_reservation.id;
  end if;
  return jsonb_build_object('reserved',true,'report_id',null,'duplicate_request',false);
end $$;
revoke all on function public.reserve_worker_link_report_upload(text,uuid) from public,anon,authenticated;
grant execute on function public.reserve_worker_link_report_upload(text,uuid) to service_role;

revoke all on function public.pending_report_queue() from public,anon;

grant execute on function public.pending_report_queue() to authenticated;

alter table public.project_stages drop column weight;

notify pgrst,'reload schema';

rollback;
