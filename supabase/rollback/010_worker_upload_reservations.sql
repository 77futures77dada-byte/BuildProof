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

drop function if exists public.cancel_worker_link_report_upload(text,uuid);
drop function if exists public.reserve_worker_link_report_upload(text,uuid);
drop table if exists public.worker_report_upload_reservations;

notify pgrst,'reload schema';
