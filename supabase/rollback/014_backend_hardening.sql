-- Rollback for 014_backend_hardening.sql. Apply only after confirming application compatibility.

drop trigger if exists projects_completion_rpc_only on public.projects;
drop function if exists public.guard_project_completion_rpc_only();
drop function if exists public.complete_project(uuid);
drop function if exists public.owner_mark_stage_progress(uuid,integer);
drop function if exists public._record_confirmed_stage_progress(uuid,integer,uuid);
drop trigger if exists stage_reports_reject_completed_project on public.stage_reports;
drop function if exists public.reject_completed_project_report_write();

drop function if exists public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text);
alter table public.stage_reports drop constraint if exists stage_reports_content_hash_check;
alter table public.stage_reports rename column content_hash to phash;
comment on column public.stage_reports.phash is null;
alter table public.stage_reports add constraint stage_reports_phash_check check (phash is null or phash ~ '^[0-9a-fA-F]{16,128}$');

create or replace function public.review_stage_reports(p_report_ids uuid[])
returns integer language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_role public.user_role; v_count integer; v_requested integer;
begin
  select role into v_role from public.profiles where id=v_uid;
  if v_uid is null or v_role is distinct from 'foreman' then raise exception 'forbidden'; end if;
  if p_report_ids is null or cardinality(p_report_ids)=0 then raise exception 'empty_report_batch'; end if;
  if cardinality(p_report_ids)>100 then raise exception 'batch_too_large'; end if;
  v_requested:=cardinality(p_report_ids);
  if (select count(distinct x) from unnest(p_report_ids) x)<>v_requested then raise exception 'duplicate_report'; end if;
  if exists(select 1 from public.stage_reports sr join public.projects p on p.id=sr.project_id
    where sr.id=any(p_report_ids) and (sr.status<>'accepted' or sr.reporter_id=v_uid
      or sr.new_percent-sr.old_percent<0 or sr.new_percent-sr.old_percent>p.review_threshold
      or sr.project_id not in (select pr.id from public.projects pr where pr.company_id=public.current_user_company_id()))) then
    raise exception 'report_not_reviewable';
  end if;
  if (select count(*) from public.stage_reports where id=any(p_report_ids))<>v_requested then raise exception 'report_not_found'; end if;
  update public.stage_reports sr set status='confirmed',confirmed_percent=sr.new_percent,reviewed_by=v_uid,reviewed_at=now()
    where sr.id=any(p_report_ids) and sr.status='accepted' and sr.reporter_id<>v_uid;
  get diagnostics v_count=row_count;
  if v_count<>v_requested then raise exception 'report_not_reviewable'; end if;
  return v_count;
end $$;
revoke all on function public.review_stage_reports(uuid[]) from public,anon;
grant execute on function public.review_stage_reports(uuid[]) to authenticated;

create or replace function public.client_project_view(p_token text default null,p_project_id uuid default null,p_owner_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public as $$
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
  select jsonb_build_object(
    'project_id',p.id,'project_name',p.name,
    'disclaimer','client.disclaimer.percentNotPayment',
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',st.name,'confirmed_percent',sr.confirmed_percent,
      'updated_at',sr.reviewed_at,
      'photos',case when visibility.photos_visible then coalesce((select jsonb_agg(jsonb_build_object('path',ph.storage_path))
        from public.photos ph where ph.report_id=sr.id), '[]'::jsonb) else '[]'::jsonb end
    ) order by st.sort_order)
    from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.reviewed_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.reviewed_at desc nulls last,report.created_at desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;
revoke all on function public.client_project_view(text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.client_project_view(text,uuid,uuid) to service_role;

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
  if (select count(*) from public.client_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=50 then raise exception 'client_link_limit'; end if;
  insert into public.client_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_client_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_client_link(uuid,uuid,text,text,timestamptz) to service_role;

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

create or replace function public.worker_link_reports(p_token text,p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',sr.id,'stage_id',sr.project_stage_id,
    'claimed_percent',coalesce(sr.claimed_percent,sr.new_percent),'status',sr.status,'created_at',sr.created_at,
    'taken_at',sr.taken_at,'device_time',sr.device_time,'uploaded_at',sr.uploaded_at,
    'photos',(select coalesce(jsonb_agg(ph.storage_path),'[]'::jsonb) from public.photos ph where ph.report_id=sr.id))
    order by sr.created_at desc),'[]'::jsonb) into v_result
  from (select * from public.stage_reports where worker_link_id=v_link.id order by created_at desc limit least(greatest(coalesce(p_limit,20),1),50)) sr;
  return v_result;
end $$;
revoke all on function public.worker_link_reports(text,integer) from public,anon,authenticated;
grant execute on function public.worker_link_reports(text,integer) to service_role;

create or replace function public.worker_link_stages(p_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',ps.id,'name',st.name,'progress_percent',ps.progress_percent)
    order by st.sort_order),'[]'::jsonb) into v_result
  from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id
  where ps.project_id=v_link.project_id;
  return jsonb_build_object('project_id',v_link.project_id,'worker_name',v_link.display_name,'stages',v_result);
end $$;
revoke all on function public.worker_link_stages(text) from public,anon,authenticated;
grant execute on function public.worker_link_stages(text) to service_role;

create or replace function public.update_stage_progress(p_project_stage_id uuid,p_new_percent integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_old integer; v_project uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_new_percent is null or p_new_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  select progress_percent,project_id into v_old,v_project from public.project_stages where id=p_project_stage_id for update;
  if not found or not public.has_project_access(v_project) or public.current_user_role() not in ('gc','foreman') then raise exception 'forbidden'; end if;
  if v_old=p_new_percent then return; end if;
  update public.project_stages set progress_percent=p_new_percent,updated_at=now(),updated_by=auth.uid() where id=p_project_stage_id;
  insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by) values(p_project_stage_id,v_old,p_new_percent,auth.uid());
end $$;

create or replace function public.company_storage_usage(p_company_id uuid,p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_bytes bigint; v_projects integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and company_id=p_company_id and role='gc') then raise exception 'forbidden'; end if;
  select count(*)::integer into v_projects from public.projects where company_id=p_company_id and status='active';
  select coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end),0)::bigint into v_bytes
  from storage.objects o join public.projects p on p.id::text=split_part(o.name,'/',1)
  where o.bucket_id='project-photos' and p.company_id=p_company_id;
  return jsonb_build_object('company_id',p_company_id,'used_bytes',v_bytes,'used_gb',round(v_bytes::numeric/1000000000,3),
    'active_projects',v_projects,'max_bytes',50000000000,'max_active_projects',10,
    'storage_limit_exceeded',v_bytes>50000000000,'project_limit_exceeded',v_projects>10);
end $$;
revoke all on function public.company_storage_usage(uuid,uuid) from public,anon,authenticated;
grant execute on function public.company_storage_usage(uuid,uuid) to service_role;

create or replace function public.submit_worker_link_report(
  p_token text,p_stage_id uuid,p_claimed_percent integer,p_taken_at timestamptz,p_device_time timestamptz,
  p_photo_paths text[],p_phash text,p_client_request_id uuid,p_decrease_reason text default null
) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_project_id uuid; v_old integer; v_threshold integer;
  v_status text; v_report_id uuid; v_duplicate uuid; v_count integer; v_paths text[]:=coalesce(p_photo_paths,'{}'::text[]);
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  select * into v_link from public.worker_links wl where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  if p_claimed_percent is null or p_claimed_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  if p_device_time is null then raise exception 'device_time_required'; end if;
  if cardinality(v_paths)<1 or cardinality(v_paths)>5 then raise exception 'invalid_photo_count'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  if p_phash is not null and p_phash !~ '^[0-9a-fA-F]{16,128}$' then raise exception 'invalid_phash'; end if;
  if exists(select 1 from unnest(v_paths) path where path is null or path !~ ('^' || v_link.project_id::text || '/worker-links/' || v_link.id::text || '/.+')) then
    raise exception 'invalid_photo_path';
  end if;
  select ps.project_id,ps.progress_percent,p.review_threshold into v_project_id,v_old,v_threshold
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_stage_id and ps.project_id=v_link.project_id for update of ps;
  if not found then raise exception 'stage_not_found'; end if;
  select sr.id into v_report_id from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.client_request_id=p_client_request_id;
  if v_report_id is not null then return jsonb_build_object('report_id',v_report_id,'duplicate_request',true); end if;
  select count(*) into v_count from public.stage_reports sr where sr.worker_link_id=v_link.id and sr.created_at>now()-interval '1 hour';
  if v_count>=10 then raise exception 'worker_link_rate_limit'; end if;
  if p_claimed_percent<v_old and (p_decrease_reason is null or p_decrease_reason not in ('rework','count_error','demolition')) then raise exception 'decrease_reason_required'; end if;
  if p_claimed_percent>=v_old and p_decrease_reason is not null then raise exception 'invalid_decrease_reason'; end if;
  v_status:=case when abs(p_claimed_percent-v_old)>v_threshold then 'pending' else 'accepted' end;
  if p_phash is not null then select sr.id into v_duplicate from public.stage_reports sr where sr.project_id=v_project_id and sr.phash=p_phash limit 1; end if;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,worker_link_id,old_percent,new_percent,
    claimed_percent,previous_confirmed_percent,status,confirmed_percent,taken_at,device_time,uploaded_at,phash,duplicate_of,client_request_id,decrease_reason)
  values(p_stage_id,v_project_id,null,v_link.id,v_old,p_claimed_percent,p_claimed_percent,v_old,v_status,
    case when v_status='accepted' then p_claimed_percent else v_old end,p_taken_at,p_device_time,now(),p_phash,v_duplicate,p_client_request_id,p_decrease_reason)
  returning id into v_report_id;
  if v_status='accepted' then update public.project_stages set progress_percent=p_claimed_percent,updated_at=now() where id=p_stage_id; end if;
  if v_status='accepted' then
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
  if (select count(*) from public.worker_links where project_id=p_project_id and revoked_at is null and expires_at>now())>=100 then raise exception 'worker_link_limit'; end if;
  insert into public.worker_links(project_id,created_by,display_name,token_hash,expires_at)
    values(p_project_id,p_created_by,btrim(p_display_name),p_token_hash,p_expires_at) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_worker_link(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_worker_link(uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.reserve_worker_link_report_upload(p_token text, p_client_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare
  v_link public.worker_links%rowtype;
  v_reservation public.worker_report_upload_reservations%rowtype;
  v_report public.stage_reports%rowtype;
  v_count integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if p_client_request_id is null then raise exception 'client_request_id_required'; end if;
  select * into v_link from public.worker_links wl where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() for update;
  if not found then raise exception 'invalid_worker_link'; end if;
  select * into v_report from public.stage_reports sr
    where sr.worker_link_id=v_link.id and sr.client_request_id=p_client_request_id;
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

create or replace function public.review_stage_report(p_report_id uuid,p_confirm boolean,p_note text default null)
returns text language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_role public.user_role; v_report public.stage_reports%rowtype;
begin
  select role into v_role from public.profiles where id=v_uid;
  if v_uid is null or v_role is distinct from 'foreman' then raise exception 'forbidden'; end if;
  select * into v_report from public.stage_reports where id=p_report_id for update;
  if not found or v_report.project_id not in
    (select p.id from public.projects p where p.company_id=public.current_user_company_id()) then raise exception 'report_not_found'; end if;
  if v_report.reporter_id=v_uid then raise exception 'self_review_forbidden'; end if;
  if v_report.status<>'pending' then raise exception 'report_not_reviewable'; end if;
  if p_confirm then
    update public.stage_reports set status='confirmed',confirmed_percent=new_percent,reviewed_by=v_uid,reviewed_at=now(),review_note=null
      where id=p_report_id;
    update public.project_stages set progress_percent=v_report.new_percent,updated_at=now(),updated_by=v_uid
      where id=v_report.project_stage_id;
    return 'confirmed';
  end if;
  update public.stage_reports set status='rejected',reviewed_by=v_uid,reviewed_at=now(),review_note=nullif(btrim(p_note),'')
    where id=p_report_id;
  return 'rejected';
end $$;
revoke all on function public.review_stage_report(uuid,boolean,text) from public,anon;
grant execute on function public.review_stage_report(uuid,boolean,text) to authenticated;

create or replace function public.submit_stage_report(
  p_project_stage_id uuid,p_new_percent int,p_comment text,p_photo_paths text[]
) returns uuid language plpgsql security definer set search_path=public as $$
declare
  v_uid uuid:=auth.uid(); v_role public.user_role; v_project uuid; v_company uuid;
  v_old integer; v_threshold integer; v_report_id uuid;
  v_paths text[]:=coalesce(p_photo_paths,array[]::text[]); v_comment text:=nullif(btrim(p_comment),'');
  v_status text;
begin
  if v_uid is null then raise exception 'authentication_required'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role is null or v_role not in ('gc','foreman','worker') then raise exception 'forbidden'; end if;
  if p_new_percent is null or p_new_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  select ps.project_id,ps.progress_percent,p.company_id,p.review_threshold into v_project,v_old,v_company,v_threshold
    from public.project_stages ps join public.projects p on p.id=ps.project_id where ps.id=p_project_stage_id for update of ps;
  if not found or not public.has_project_access(v_project) then raise exception 'forbidden'; end if;
  if exists(select 1 from unnest(v_paths) path where path is null or path !~ ('^'||v_project::text||'/.+')) then raise exception 'invalid_photo_path'; end if;
  if v_role='worker' and p_new_percent>v_old and cardinality(v_paths)<1 then raise exception 'photo_required_for_progress'; end if;
  if p_new_percent<v_old and v_comment is null then raise exception 'comment_required_for_decrease'; end if;
  if p_new_percent=v_old and cardinality(v_paths)=0 and v_comment is null then raise exception 'nothing_to_report'; end if;
  select sr.id into v_report_id from public.stage_reports sr
    where sr.project_stage_id=p_project_stage_id and sr.reporter_id=v_uid and sr.new_percent=p_new_percent
      and sr.comment is not distinct from v_comment and sr.created_at>=now()-interval '10 minutes'
      and (select coalesce(array_agg(ph.storage_path order by ph.storage_path),array[]::text[]) from public.photos ph where ph.report_id=sr.id)
        =(select coalesce(array_agg(path order by path),array[]::text[]) from unnest(v_paths) path)
    order by sr.created_at desc limit 1;
  if v_report_id is not null then return v_report_id; end if;
  v_status:=case when p_new_percent-v_old>v_threshold then 'pending' else 'accepted' end;
  if v_status='accepted' then update public.project_stages set progress_percent=p_new_percent,updated_at=now(),updated_by=v_uid where id=p_project_stage_id; end if;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,old_percent,new_percent,comment,status,confirmed_percent)
    values(p_project_stage_id,v_project,v_uid,v_old,p_new_percent,v_comment,v_status,case when v_status='accepted' then p_new_percent else v_old end)
    returning id into v_report_id;
  insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id)
    values(p_project_stage_id,v_old,p_new_percent,v_uid,v_report_id);
  insert into public.photos(project_id,project_stage_id,storage_path,caption,uploaded_by,report_id)
    select v_project,p_project_stage_id,path,v_comment,v_uid,v_report_id from unnest(v_paths) path;
  return v_report_id;
end $$;
revoke all on function public.submit_stage_report(uuid,int,text,text[]) from public,anon;
grant execute on function public.submit_stage_report(uuid,int,text,text[]) to authenticated;

drop policy if exists project_photos_delete on storage.objects;
create policy project_photos_delete on storage.objects for delete to authenticated using (
  bucket_id='project-photos' and (
    (public.current_user_role()='gc' and (
      case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then public.has_project_access(((storage.foldername(name))[1])::uuid) else false end
      or exists(select 1 from public.photos p where p.storage_path=name and public.has_project_access(p.project_id))
    ))
    or owner_id=auth.uid()::text
    or exists(select 1 from public.photos p where p.storage_path=name and p.uploaded_by=auth.uid())
  )
);

notify pgrst,'reload schema';