-- Apply after the preceding numbered migration.
begin;
-- C13: allow authorized orphan/reservation cleanup without reopening business writes.
create or replace function public.guard_project_photo_storage()
returns trigger language plpgsql security definer set search_path=public,storage as $$
declare v_name text; v_bucket text; v_project_id uuid; v_company_id uuid; v_status text; v_size bigint;
begin
  if tg_op='DELETE' then v_name:=old.name; v_bucket:=old.bucket_id;
  else v_name:=new.name; v_bucket:=new.bucket_id; end if;
  if v_bucket<>'project-photos' then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  if coalesce((storage.foldername(v_name))[1],'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if tg_op='DELETE' then return old; end if;
    raise exception 'invalid_photo_path';
  end if;
  v_project_id:=((storage.foldername(v_name))[1])::uuid;
  select p.company_id,p.status into v_company_id,v_status from public.projects p where p.id=v_project_id;
  if v_company_id is null then
    if tg_op='DELETE' then return old; end if;
    raise exception 'project_not_found';
  end if;
  perform 1 from public.companies c where c.id=v_company_id for update;
  if tg_op='DELETE' then return old; end if;
  if not public.company_can_write(v_company_id) then raise exception 'company_read_only'; end if;
  if tg_op='DELETE' then return old; end if;
  if v_status='paused' then raise exception 'project_paused'; end if;
  v_size:=case when coalesce(new.metadata->>'size','') ~ '^[0-9]+$' then (new.metadata->>'size')::bigint else 0 end;
  if (v_size>0 and public.company_storage_used(v_company_id)
       - (case when tg_op='UPDATE' and old.bucket_id='project-photos' and coalesce(old.metadata->>'size','') ~ '^[0-9]+$'
           then (old.metadata->>'size')::bigint else 0 end)
       + v_size > 50::bigint*1024*1024*1024) then
    raise exception 'storage_limit_exceeded';
  end if;
  return new;
end $$;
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

drop policy if exists photos_delete on public.photos;
create policy photos_delete on public.photos for delete to authenticated using
 (public.has_project_access(project_id) and (public.current_user_role()='gc' or uploaded_by=auth.uid()) and report_id is null);

notify pgrst,'reload schema';

commit;
