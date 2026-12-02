-- 013: hardening on top of 009-012 (already applied to the live DB by hand; keep in repo so the migration history matches).
-- ===== 013: hardening on top of 009-012 =====
-- 1) Clients (authenticated/anon) can never set trial/payment columns; SQL Editor, service_role and definer RPCs can.
create or replace function public.protect_company_billing_columns()
returns trigger language plpgsql set search_path=public as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op='INSERT' then
      new.payment_status:='trial'; new.trial_ends_at:=now()+interval '30 days';
    else
      new.payment_status:=old.payment_status; new.trial_ends_at:=old.trial_ends_at;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_company_billing on public.companies;
create trigger protect_company_billing before insert or update on public.companies
  for each row execute function public.protect_company_billing_columns();

-- 2) Storage: one guard only (009 trigger removed: duplicate, 50 GB vs 50 GiB). Missing size no longer blocks uploads.
drop trigger if exists company_storage_limit_before_insert on storage.objects;
drop function if exists public.enforce_company_storage_limit();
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

-- 3) Billing guard: paused objects are read-only, cascade-delete-safe, links can still be revoked in read-only mode, project limit serialized per firm.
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

-- 4) Photo rows cannot smuggle path traversal.
create or replace function public.enforce_photo_project_path()
returns trigger language plpgsql set search_path=public as $$
begin
  if split_part(new.storage_path,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or lower(split_part(new.storage_path,'/',1))<>new.project_id::text
    or new.storage_path ~ '(^|/)\.\.(/|$)' then
    raise exception 'photo_project_path_mismatch';
  end if;
  return new;
end $$;

notify pgrst,'reload schema';
