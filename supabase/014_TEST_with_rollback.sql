-- Disposable verification only: run pgTAP fixtures, restore the pre-014 schema, and roll back all fixture data.
-- Run only against a disposable Supabase database.
begin;
-- 014: close backend authorization, report-integrity, and quota gaps.

-- Keep the upload limit and the displayed company quota on the same unit/rule.
create or replace function public.company_storage_usage(p_company_id uuid,p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_bytes bigint; v_projects integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and company_id=p_company_id and role='gc') then
    raise exception 'forbidden';
  end if;
  select count(*)::integer into v_projects from public.projects
    where company_id=p_company_id and status<>'completed';
  select coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]+$'
    then (o.metadata->>'size')::bigint else 0 end),0)::bigint into v_bytes
  from storage.objects o join public.projects p on p.id::text=split_part(o.name,'/',1)
  where o.bucket_id='project-photos' and p.company_id=p_company_id;
  return jsonb_build_object('company_id',p_company_id,'used_bytes',v_bytes,
    'used_gb',round(v_bytes::numeric/1000000000,3),'active_projects',v_projects,
    'max_bytes',53687091200,'max_active_projects',10,
    'storage_limit_exceeded',v_bytes>53687091200,'project_limit_exceeded',v_projects>10);
end $$;
revoke all on function public.company_storage_usage(uuid,uuid) from public,anon,authenticated;
grant execute on function public.company_storage_usage(uuid,uuid) to service_role;

-- Serialize the per-project link caps before counting.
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

-- Reviewers may only review their assigned projects; GC remains firm-scoped.
create or replace function public.review_stage_reports(p_report_ids uuid[])
returns integer language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_role public.user_role; v_count integer; v_requested integer;
begin
  select role into v_role from public.profiles where id=v_uid;
  if v_uid is null or v_role is null or v_role not in ('foreman','gc') then raise exception 'forbidden'; end if;
  if p_report_ids is null or cardinality(p_report_ids)=0 then raise exception 'empty_report_batch'; end if;
  if cardinality(p_report_ids)>100 then raise exception 'batch_too_large'; end if;
  v_requested:=cardinality(p_report_ids);
  if (select count(distinct x) from unnest(p_report_ids) x)<>v_requested then raise exception 'duplicate_report'; end if;
  if (select count(*) from public.stage_reports where id=any(p_report_ids))<>v_requested then
    raise exception 'report_not_found';
  end if;
  if exists(select 1 from public.stage_reports sr join public.projects p on p.id=sr.project_id
    where sr.id=any(p_report_ids) and p.status='completed') then raise exception 'project_completed'; end if;
  if exists(
    select 1 from public.stage_reports sr join public.projects p on p.id=sr.project_id
    where sr.id=any(p_report_ids) and (
      sr.status<>'accepted' or sr.reporter_id=v_uid
      or abs(coalesce(sr.claimed_percent,sr.new_percent)-coalesce(sr.previous_confirmed_percent,sr.old_percent))>p.review_threshold
      or p.company_id is distinct from public.current_user_company_id()
      or (v_role='foreman' and not public.has_project_access(sr.project_id))
    )
  ) then raise exception 'report_not_reviewable'; end if;
  update public.stage_reports sr set status='confirmed',
    confirmed_percent=coalesce(sr.claimed_percent,sr.new_percent),reviewed_by=v_uid,reviewed_at=now(),review_note=null
    where sr.id=any(p_report_ids) and sr.status='accepted' and sr.reporter_id is distinct from v_uid;
  get diagnostics v_count=row_count;
  if v_count<>v_requested then raise exception 'report_not_reviewable'; end if;
  return v_count;
end $$;
revoke all on function public.review_stage_reports(uuid[]) from public,anon;
grant execute on function public.review_stage_reports(uuid[]) to authenticated;

create or replace function public.review_stage_report(p_report_id uuid,p_confirm boolean,p_note text default null)
returns text language plpgsql security definer set search_path=public as $$
declare
  v_uid uuid:=auth.uid(); v_role public.user_role; v_report public.stage_reports%rowtype;
  v_stage_percent integer; v_project_status public.project_status;
begin
  select role into v_role from public.profiles where id=v_uid;
  if v_uid is null or v_role is null or v_role not in ('foreman','gc') then raise exception 'forbidden'; end if;
  select * into v_report from public.stage_reports where id=p_report_id for update;
  if not found or v_report.project_id not in
    (select p.id from public.projects p where p.company_id=public.current_user_company_id()) then
    raise exception 'report_not_found';
  end if;
  if v_role='foreman' and not public.has_project_access(v_report.project_id) then raise exception 'report_not_found'; end if;
  if v_report.reporter_id=v_uid then raise exception 'self_review_forbidden'; end if;
  if v_report.status<>'pending' then raise exception 'report_not_reviewable'; end if;
  select ps.progress_percent,p.status into v_stage_percent,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=v_report.project_stage_id for update of ps;
  if not found then raise exception 'stage_not_found'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if p_confirm then
    if v_report.new_percent<v_stage_percent then
      update public.stage_reports set status='confirmed',confirmed_percent=v_stage_percent,
        reviewed_by=v_uid,reviewed_at=now(),review_note='confirmed_without_stage_rollback'
        where id=p_report_id;
    else
      update public.stage_reports set status='confirmed',confirmed_percent=v_report.new_percent,
        reviewed_by=v_uid,reviewed_at=now(),review_note=null where id=p_report_id;
      if v_report.new_percent is distinct from v_stage_percent then
        update public.project_stages set progress_percent=v_report.new_percent,updated_at=now(),updated_by=v_uid
          where id=v_report.project_stage_id;
        insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id,reason)
          select v_report.project_stage_id,v_stage_percent,v_report.new_percent,v_uid,v_report.id,v_report.decrease_reason
          where not exists(select 1 from public.stage_history where report_id=v_report.id);
      end if;
    end if;
    return 'confirmed';
  end if;
  update public.stage_reports set status='rejected',reviewed_by=v_uid,reviewed_at=now(),review_note=nullif(btrim(p_note),'')
    where id=p_report_id;
  return 'rejected';
end $$;
revoke all on function public.review_stage_report(uuid,boolean,text) from public,anon;
grant execute on function public.review_stage_report(uuid,boolean,text) to authenticated;

-- Authenticated clients cannot complete projects by direct UPDATE; only the owner RPC may do so.
create or replace function public.guard_project_completion_rpc_only()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op='UPDATE' and old.status is distinct from new.status and new.status='completed'
    and auth.role()='authenticated' and current_user='authenticated' then
    raise exception 'project_completion_rpc_only';
  end if;
  return new;
end $$;
drop trigger if exists projects_completion_rpc_only on public.projects;
create trigger projects_completion_rpc_only before update of status on public.projects
  for each row execute function public.guard_project_completion_rpc_only();

create or replace function public.complete_project(p_project_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.projects p where p.id=p_project_id and p.company_id=public.current_user_company_id()) then
    raise exception 'project_not_found';
  end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  update public.projects set status='completed' where id=p_project_id and status<>'completed';
  return found;
end $$;
revoke all on function public.complete_project(uuid) from public,anon;
grant execute on function public.complete_project(uuid) to authenticated;

-- All account-based progress changes use the same confirmed-report/history path.
create or replace function public._record_confirmed_stage_progress(p_stage_id uuid,p_percent integer,p_actor_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_project_id uuid; v_old_percent integer; v_project_status public.project_status; v_report_id uuid;
begin
  if p_percent is null or p_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  select ps.project_id,ps.progress_percent,p.status into v_project_id,v_old_percent,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_stage_id for update of ps;
  if not found or not public.has_project_access(v_project_id) then raise exception 'forbidden'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  update public.project_stages set progress_percent=p_percent,updated_at=now(),updated_by=p_actor_id where id=p_stage_id;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,old_percent,new_percent,claimed_percent,
    previous_confirmed_percent,status,confirmed_percent,reviewed_by,reviewed_at)
  values(p_stage_id,v_project_id,p_actor_id,v_old_percent,p_percent,p_percent,v_old_percent,'confirmed',p_percent,p_actor_id,now())
  returning id into v_report_id;
  if p_percent is distinct from v_old_percent then
    insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id)
      values(p_stage_id,v_old_percent,p_percent,p_actor_id,v_report_id);
  end if;
end $$;
revoke all on function public._record_confirmed_stage_progress(uuid,integer,uuid) from public,anon,authenticated,service_role;

create or replace function public.owner_mark_stage_progress(p_stage_id uuid,p_percent integer)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  perform public._record_confirmed_stage_progress(p_stage_id,p_percent,auth.uid());
end $$;
revoke all on function public.owner_mark_stage_progress(uuid,integer) from public,anon;
grant execute on function public.owner_mark_stage_progress(uuid,integer) to authenticated;

create or replace function public.update_stage_progress(p_project_stage_id uuid,p_new_percent integer)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() not in ('gc','foreman') then raise exception 'forbidden'; end if;
  perform public._record_confirmed_stage_progress(p_project_stage_id,p_new_percent,auth.uid());
end $$;
revoke all on function public.update_stage_progress(uuid,integer) from public,anon;
grant execute on function public.update_stage_progress(uuid,integer) to authenticated;

-- Compare every worker claim with the most recently confirmed value, not with another unreviewed claim.
create or replace function public.submit_stage_report(
  p_project_stage_id uuid,p_new_percent int,p_comment text,p_photo_paths text[]
) returns uuid language plpgsql security definer set search_path=public,storage as $$
declare
  v_uid uuid:=auth.uid(); v_role public.user_role; v_project uuid; v_company uuid;
  v_old integer; v_confirmed integer; v_threshold integer; v_project_status public.project_status;
  v_report_id uuid; v_paths text[]:=coalesce(p_photo_paths,array[]::text[]);
  v_comment text:=nullif(btrim(p_comment),''); v_status text;
begin
  if v_uid is null then raise exception 'authentication_required'; end if;
  select role into v_role from public.profiles where id=v_uid;
  if v_role is null or v_role not in ('gc','foreman','worker') then raise exception 'forbidden'; end if;
  if p_new_percent is null or p_new_percent not between 0 and 100 then raise exception 'invalid_percent'; end if;
  select ps.project_id,ps.progress_percent,p.company_id,p.review_threshold,p.status
    into v_project,v_old,v_company,v_threshold,v_project_status
    from public.project_stages ps join public.projects p on p.id=ps.project_id
    where ps.id=p_project_stage_id for update of ps;
  if not found or not public.has_project_access(v_project) then raise exception 'forbidden'; end if;
  if v_project_status='completed' then raise exception 'project_completed'; end if;
  if cardinality(v_paths)>5 then raise exception 'invalid_photo_count'; end if;
  if exists(select 1 from unnest(v_paths) path where path is null
      or path !~ ('^'||v_project::text||'/.+') or path ~ '(^|/)\.\.(/|$)') then
    raise exception 'invalid_photo_path';
  end if;
  if exists(select 1 from unnest(v_paths) path group by path having count(*)>1) then raise exception 'duplicate_photo_path'; end if;
  if exists(select 1 from unnest(v_paths) path where not exists(
      select 1 from storage.objects o where o.bucket_id='project-photos' and o.name=path
        and split_part(o.name,'/',1)=v_project::text)) then
    raise exception 'photo_object_not_found';
  end if;
  if v_role='worker' and p_new_percent>v_old and cardinality(v_paths)<1 then raise exception 'photo_required_for_progress'; end if;
  if p_new_percent<v_old and v_comment is null then raise exception 'comment_required_for_decrease'; end if;
  if p_new_percent=v_old and cardinality(v_paths)=0 and v_comment is null then raise exception 'nothing_to_report'; end if;
  select coalesce(sr.confirmed_percent,sr.new_percent) into v_confirmed
    from public.stage_reports sr where sr.project_stage_id=p_project_stage_id and sr.status='confirmed'
    order by sr.reviewed_at desc nulls last,sr.created_at desc,sr.id desc limit 1;
  if v_confirmed is null then
    select sr.previous_confirmed_percent into v_confirmed from public.stage_reports sr
      where sr.project_stage_id=p_project_stage_id and sr.previous_confirmed_percent is not null
      order by sr.created_at,sr.id limit 1;
  end if;
  v_confirmed:=coalesce(v_confirmed,v_old);
  select sr.id into v_report_id from public.stage_reports sr
    where sr.project_stage_id=p_project_stage_id and sr.reporter_id=v_uid and sr.new_percent=p_new_percent
      and sr.comment is not distinct from v_comment and sr.created_at>=now()-interval '10 minutes'
      and (select coalesce(array_agg(ph.storage_path order by ph.storage_path),array[]::text[]) from public.photos ph where ph.report_id=sr.id)
        =(select coalesce(array_agg(path order by path),array[]::text[]) from unnest(v_paths) path)
    order by sr.created_at desc limit 1;
  if v_report_id is not null then return v_report_id; end if;
  v_status:=case when abs(p_new_percent-v_confirmed)>v_threshold then 'pending' else 'accepted' end;
  if v_status='accepted' and p_new_percent is distinct from v_old then
    update public.project_stages set progress_percent=p_new_percent,updated_at=now(),updated_by=v_uid where id=p_project_stage_id;
  end if;
  insert into public.stage_reports(project_stage_id,project_id,reporter_id,old_percent,new_percent,claimed_percent,
    previous_confirmed_percent,comment,status,confirmed_percent)
  values(p_project_stage_id,v_project,v_uid,v_old,p_new_percent,p_new_percent,v_confirmed,v_comment,v_status,
    case when v_status='accepted' then p_new_percent else v_confirmed end)
  returning id into v_report_id;
  if v_status='accepted' and p_new_percent is distinct from v_old then
    insert into public.stage_history(project_stage_id,old_percent,new_percent,changed_by,report_id)
      values(p_project_stage_id,v_old,p_new_percent,v_uid,v_report_id);
  end if;
  insert into public.photos(project_id,project_stage_id,storage_path,caption,uploaded_by,report_id)
    select v_project,p_project_stage_id,path,v_comment,v_uid,v_report_id from unnest(v_paths) path;
  return v_report_id;
end $$;
revoke all on function public.submit_stage_report(uuid,int,text,text[]) from public,anon;
grant execute on function public.submit_stage_report(uuid,int,text,text[]) to authenticated;

-- Reports on completed projects are closed even for direct authenticated table writes.
create or replace function public.reject_completed_project_report_write()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.projects p where p.id=new.project_id and p.status='completed') then
    raise exception 'project_completed';
  end if;
  return new;
end $$;
drop trigger if exists stage_reports_reject_completed_project on public.stage_reports;
create trigger stage_reports_reject_completed_project before insert or update on public.stage_reports
  for each row execute function public.reject_completed_project_report_write();

-- Worker-link reads include project/link state; failed/returned reports include their review note.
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

create or replace function public.worker_link_reports(p_token text,p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_link public.worker_links%rowtype; v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  update public.worker_links wl set last_used_at=now() where wl.token_hash=encode(digest(p_token,'sha256'),'hex')
    and wl.revoked_at is null and wl.expires_at>now() returning wl.* into v_link;
  if not found then raise exception 'invalid_worker_link'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',sr.id,'stage_id',sr.project_stage_id,
    'claimed_percent',coalesce(sr.claimed_percent,sr.new_percent),'status',sr.status,'review_note',sr.review_note,
    'created_at',sr.created_at,'taken_at',sr.taken_at,'device_time',sr.device_time,'uploaded_at',sr.uploaded_at,
    'photos',(select coalesce(jsonb_agg(ph.storage_path),'[]'::jsonb) from public.photos ph where ph.report_id=sr.id))
    order by sr.created_at desc),'[]'::jsonb) into v_result
  from (select * from public.stage_reports where worker_link_id=v_link.id
    order by created_at desc limit least(greatest(coalesce(p_limit,20),1),50)) sr;
  return v_result;
end $$;
revoke all on function public.worker_link_reports(text,integer) from public,anon,authenticated;
grant execute on function public.worker_link_reports(text,integer) to service_role;

-- New values are SHA-256 content hashes. Preserve existing rows during the rename;
-- the old column accepted values that may have come from another hash scheme.
alter table public.stage_reports drop constraint if exists stage_reports_phash_check;
alter table public.stage_reports rename column phash to content_hash;
comment on column public.stage_reports.content_hash is
  'New writes are SHA-256 over image bytes. Legacy values from before migration 014 may use another digest format.';

drop function if exists public.submit_worker_link_report(text,uuid,integer,timestamptz,timestamptz,text[],text,uuid,text);
create function public.submit_worker_link_report(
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

-- Ensure client links can only turn same-project photo paths into signed URLs.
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

-- A report-linked object is immutable through Storage DELETE. GC can delete only
-- unreferenced files on projects they currently have access to.
drop policy if exists project_photos_delete on storage.objects;
create policy project_photos_delete on storage.objects for delete to authenticated using (
  bucket_id='project-photos'
  and case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_project_access(((storage.foldername(name))[1])::uuid) else false end
  and public.current_user_role()='gc'
  and not exists(select 1 from public.photos ph where ph.storage_path=name and ph.report_id is not null)
);

-- Completing through the RPC closes reporting; resuming a completed project is explicit.
create or replace function public.resume_project(p_project_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.projects p where p.id=p_project_id and p.company_id=public.current_user_company_id()) then
    raise exception 'project_not_found';
  end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  update public.projects set status='active' where id=p_project_id and status in ('paused','completed');
  return found;
end $$;
revoke all on function public.resume_project(uuid) from public,anon;
grant execute on function public.resume_project(uuid) to authenticated;

notify pgrst,'reload schema';

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(40);

insert into public.companies(id,name) values
 ('14000000-0000-4000-8000-000000000001','014 firm');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('14100000-0000-4000-8000-000000000001','authenticated','authenticated','owner@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000002','authenticated','authenticated','foreman@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000003','authenticated','authenticated','worker@hardening.test','',now(),'{}','{}',now(),now()),
 ('14100000-0000-4000-8000-000000000004','authenticated','authenticated','client@hardening.test','',now(),'{}','{}',now(),now());
insert into public.profiles(id,company_id,full_name,role) values
 ('14100000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','Owner 014','gc'),
 ('14100000-0000-4000-8000-000000000002','14000000-0000-4000-8000-000000000001','Foreman 014','foreman'),
 ('14100000-0000-4000-8000-000000000003','14000000-0000-4000-8000-000000000001','Worker 014','worker'),
 ('14100000-0000-4000-8000-000000000004','14000000-0000-4000-8000-000000000001','Client 014','client');
insert into public.projects(id,company_id,name,status) values
 ('14200000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','014 Project One','active'),
 ('14200000-0000-4000-8000-000000000002','14000000-0000-4000-8000-000000000001','014 Project Two','active'),
 ('14200000-0000-4000-8000-000000000003','14000000-0000-4000-8000-000000000001','014 Paused Project','paused');
insert into public.project_access(project_id,user_id) values
 ('14200000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000002'),
 ('14200000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000003');
insert into public.project_stages(id,project_id,stage_template_id)
 select '14300000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000001',id from public.stage_templates where sort_order=1;
insert into public.project_stages(id,project_id,stage_template_id)
 select '14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',id from public.stage_templates where sort_order=1;
insert into public.worker_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('14400000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000001','Worker 014',encode(digest('worker-014-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days'),
 ('14400000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002','Worker 014 Two',encode(digest('worker-014-two-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into public.client_links(id,project_id,display_name,token_hash,created_by,expires_at) values
 ('14500000-0000-4000-8000-000000000001','14200000-0000-4000-8000-000000000002','Client 014',encode(digest('client-014-token','sha256'),'hex'),'14100000-0000-4000-8000-000000000001',now()+interval '10 days');
insert into storage.buckets(id,name,public) values('project-photos','project-photos',false) on conflict(id) do nothing;
insert into storage.objects(bucket_id,name,metadata) values
 ('project-photos','14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/second.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/worker-links/14400000-0000-4000-8000-000000000002/completed.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/review/evidence.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000002/orphan.jpg','{"size":100}'::jsonb),
 ('project-photos','14200000-0000-4000-8000-000000000001/orphan.jpg','{"size":100}'::jsonb);

select is((select count(*) from information_schema.columns where table_schema='public' and table_name='stage_reports'
  and column_name='content_hash'),1::bigint,'stage_reports exposes content_hash');
select is((select count(*) from information_schema.columns where table_schema='public' and table_name='stage_reports'
  and column_name='phash'),0::bigint,'legacy phash column is removed');
select is((select position('pg_advisory_xact_lock' in pg_get_functiondef('public.create_worker_link(uuid,uuid,text,text,timestamptz)'::regprocedure))
  < position('count(*)' in pg_get_functiondef('public.create_worker_link(uuid,uuid,text,text,timestamptz)'::regprocedure)),true,
  'worker link cap is serialized before count');
select is((select position('pg_advisory_xact_lock' in pg_get_functiondef('public.create_client_link(uuid,uuid,text,text,timestamptz)'::regprocedure))
  < position('count(*)' in pg_get_functiondef('public.create_client_link(uuid,uuid,text,text,timestamptz)'::regprocedure)),true,
  'client link cap is serialized before count');

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('search_path','public,extensions,storage',true);
select is((public.company_storage_usage('14000000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000001')->>'max_bytes')::bigint,
  53687091200::bigint,'storage report uses the enforced 50 GiB limit');
select is((public.company_storage_usage('14000000-0000-4000-8000-000000000001','14100000-0000-4000-8000-000000000001')->>'active_projects')::integer,
  3,'storage report counts paused objects with every non-completed project');

select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000001')->>'reserved')::boolean,
  true,'first worker report request reserves upload');
select is(public.submit_worker_link_report('worker-014-token','14300000-0000-4000-8000-000000000001',25,now(),now(),
  array['14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg'],repeat('a',64),
  '14600000-0000-4000-8000-000000000001',null)->>'status','accepted','a first 25 point report is accepted');
select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000002')->>'reserved')::boolean,
  true,'second worker report request reserves upload');
select is(
  (public.submit_worker_link_report('worker-014-token','14300000-0000-4000-8000-000000000001',50,now(),now(),
    array['14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/second.jpg'],repeat('b',64),
    '14600000-0000-4000-8000-000000000002',null)->>'status'='pending'
   and (select progress_percent from public.project_stages where id='14300000-0000-4000-8000-000000000001')=25
   and (select count(*)=0 from public.stage_history where report_id=(select id from public.stage_reports where client_request_id='14600000-0000-4000-8000-000000000002'))),
  true,'unconfirmed 25 point steps accumulate from confirmed baseline and pending reports add no history');
select is((public.reserve_worker_link_report_upload('worker-014-token','14600000-0000-4000-8000-000000000002')->>'duplicate_request')::boolean,
  true,'retry with the same request ID returns the existing report and retained photos');
select is((select length(content_hash)=64 from public.stage_reports where client_request_id='14600000-0000-4000-8000-000000000001'),
  true,'content_hash contains a full SHA-256 digest');
select is(public.worker_link_reports('worker-014-token')->'0'->>'review_note',null::text,
  'worker reports include a review_note field');
select is((public.worker_link_stages('worker-014-two-token')->>'project_name','014 Project Two')
  and public.worker_link_stages('worker-014-two-token')->>'project_status'='active'
  and (public.worker_link_stages('worker-014-two-token')->>'expires_at')::timestamptz is not null,
  true,'worker stage response includes project name/status and link expiry');

insert into public.stage_reports(id,project_stage_id,project_id,reporter_id,old_percent,new_percent,claimed_percent,
  previous_confirmed_percent,status,confirmed_percent,comment)
values
 ('14700000-0000-4000-8000-000000000001','14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',
  '14100000-0000-4000-8000-000000000003',0,50,50,0,'pending',0,'old pending'),
 ('14700000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002','14200000-0000-4000-8000-000000000002',
  '14100000-0000-4000-8000-000000000003',60,70,70,60,'accepted',70,'small report');
update public.project_stages set progress_percent=60 where id='14300000-0000-4000-8000-000000000002';
select set_config('request.jwt.claims','{"role":"service_role"}',true);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000002","email":"foreman@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.review_stage_reports(array['14700000-0000-4000-8000-000000000002']::uuid[])$$,
  'P0001','report_not_reviewable','foreman cannot batch-confirm an unassigned same-company report');
select throws_ok($$select public.review_stage_report('14700000-0000-4000-8000-000000000001',true,null)$$,
  'P0001','report_not_found','foreman cannot individually review an unassigned same-company report');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select is(public.review_stage_reports(array['14700000-0000-4000-8000-000000000002']::uuid[]),1,
  'GC retains firm-wide batch review');
select is(public.review_stage_report('14700000-0000-4000-8000-000000000001',true,null),'confirmed',
  'older pending report can be confirmed');
select is((select progress_percent=60 from public.project_stages where id='14300000-0000-4000-8000-000000000002')
  and (select review_note='confirmed_without_stage_rollback' from public.stage_reports where id='14700000-0000-4000-8000-000000000001'),
  true,'confirming an older lower report keeps stage progress and records a note');
select is((select confirmed_percent=60 from public.stage_reports where id='14700000-0000-4000-8000-000000000001'),
  true,'stale confirmation preserves the confirmed baseline for future threshold checks');
select lives_ok($$select public.owner_mark_stage_progress('14300000-0000-4000-8000-000000000002',75)$$,
  'GC can mark stage progress through confirmed report path');
select is((select status='confirmed' and reporter_id='14100000-0000-4000-8000-000000000001'::uuid
  and reviewed_by='14100000-0000-4000-8000-000000000001'::uuid
  from public.stage_reports where project_stage_id='14300000-0000-4000-8000-000000000002'
  order by created_at desc,id desc limit 1),true,'owner mark creates a confirmed report authored/reviewed by GC');
reset role;
set local role service_role;
update public.stage_reports set status='pending' where id=(select id from public.stage_reports
  where project_stage_id='14300000-0000-4000-8000-000000000002' and reporter_id='14100000-0000-4000-8000-000000000001'
  order by created_at desc,id desc limit 1);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.review_stage_report((select id from public.stage_reports
  where project_stage_id='14300000-0000-4000-8000-000000000002' and reporter_id='14100000-0000-4000-8000-000000000001'
  order by created_at desc,id desc limit 1),true,null)$$,
  'P0001','self_review_forbidden','GC cannot review a report they authored');
select lives_ok($$select public.update_stage_progress('14300000-0000-4000-8000-000000000002',80)$$,
  'legacy update_stage_progress remains available through the same confirmed-report path');

insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible,updated_by)
 values('14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',true,true,'14100000-0000-4000-8000-000000000001');
alter table public.photos disable trigger photo_project_path_guard;
insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
select '14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',
       '14200000-0000-4000-8000-000000000002/visible/local.jpg','14100000-0000-4000-8000-000000000001',r.id
from public.stage_reports r where r.project_stage_id='14300000-0000-4000-8000-000000000002'
order by r.created_at desc,r.id desc limit 1;
insert into public.photos(project_id,project_stage_id,storage_path,uploaded_by,report_id)
select '14200000-0000-4000-8000-000000000002','14300000-0000-4000-8000-000000000002',
       '14200000-0000-4000-8000-000000000001/legacy/foreign.jpg','14100000-0000-4000-8000-000000000001',r.id
from public.stage_reports r where r.project_stage_id='14300000-0000-4000-8000-000000000002'
order by r.created_at desc,r.id desc limit 1;
alter table public.photos enable trigger photo_project_path_guard;
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select is((public.client_project_view('client-014-token',null,null)->'stages'->0->'photos'->0->>'path',
  '14200000-0000-4000-8000-000000000002/visible/local.jpg'),
  true,'client view excludes legacy photo paths outside the project prefix');

reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/worker-links/14400000-0000-4000-8000-000000000001/first.jpg'),1::bigint,
  'GC cannot delete a photo referenced by a report');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000002","email":"foreman@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg'),1::bigint,
  'foreman without project access cannot delete even an unreferenced object');
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg'),1::bigint,
  'foreman with project access still cannot delete photos');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
delete from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000002/orphan.jpg'),0::bigint,
  'GC with access can delete an unreferenced photo');
delete from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg';
select is((select count(*) from storage.objects where name='14200000-0000-4000-8000-000000000001/orphan.jpg'),0::bigint,
  'GC with access can delete an unreferenced photo on an assigned object');

select throws_ok($$update public.projects set status='completed' where id='14200000-0000-4000-8000-000000000002'$$,
  'P0001','project_completion_rpc_only','authenticated cannot complete project with direct UPDATE');
select is(public.complete_project('14200000-0000-4000-8000-000000000002'),true,'GC can complete own project through RPC');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000002',90,null,array[]::text[])$$,
  'P0001','project_completed','account report submission is rejected for completed project');
select throws_ok($$select public.update_stage_progress('14300000-0000-4000-8000-000000000002',90)$$,
  'P0001','project_completed','confirmed progress updates are rejected for completed project');
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select throws_ok($$select public.reserve_worker_link_report_upload('worker-014-two-token','14800000-0000-4000-8000-000000000001')$$,
  'P0001','project_completed','worker link upload reservation is rejected for completed project');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","email":"owner@hardening.test","role":"authenticated"}',true);
select throws_ok($$select public.submit_worker_link_report('worker-014-two-token','14300000-0000-4000-8000-000000000002',80,now(),now(),
  array['14200000-0000-4000-8000-000000000002/worker-links/14400000-0000-4000-8000-000000000002/completed.jpg'],repeat('c',64),
  '14800000-0000-4000-8000-000000000002',null)$$,
  'P0001','project_completed','worker report RPC rejects a completed project even with a pre-existing reservation');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000001/a.jpg','14200000-0000-4000-8000-000000000001/b.jpg',
        '14200000-0000-4000-8000-000000000001/c.jpg','14200000-0000-4000-8000-000000000001/d.jpg',
        '14200000-0000-4000-8000-000000000001/e.jpg','14200000-0000-4000-8000-000000000001/f.jpg')$$,
  'P0001','invalid_photo_count','direct account report rejects more than five photo paths');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000002/foreign.jpg'])$$,
  'P0001','invalid_photo_path','direct account report rejects a storage path from another project');
select throws_ok($$select public.submit_stage_report('14300000-0000-4000-8000-000000000001',50,null,
  array['14200000-0000-4000-8000-000000000001/not-uploaded.jpg'])$$,
  'P0001','photo_object_not_found','direct account report rejects a path with no uploaded storage object');
select is(public.resume_project('14200000-0000-4000-8000-000000000002'),true,'GC can explicitly resume a completed project');

select * from finish();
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
rollback;
