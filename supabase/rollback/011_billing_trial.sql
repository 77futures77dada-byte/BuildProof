drop trigger if exists project_photo_storage_limit on storage.objects;
drop function if exists public.guard_project_photo_storage();

drop trigger if exists billing_guard_upload_reservations on public.worker_report_upload_reservations;
drop trigger if exists billing_guard_client_visibility on public.project_stage_client_visibility;
drop trigger if exists billing_guard_client_links on public.client_links;
drop trigger if exists billing_guard_worker_links on public.worker_links;
drop trigger if exists billing_guard_issues on public.issues;
drop trigger if exists billing_guard_tasks on public.tasks;
drop trigger if exists billing_guard_photos on public.photos;
drop trigger if exists photo_project_path_guard on public.photos;
drop function if exists public.enforce_photo_project_path();
drop trigger if exists billing_guard_stage_reports on public.stage_reports;
drop trigger if exists billing_guard_stage_history on public.stage_history;
drop trigger if exists billing_guard_project_stages on public.project_stages;
drop trigger if exists billing_guard_project_access on public.project_access;
drop trigger if exists billing_guard_projects on public.projects;
drop function if exists public.billing_guard_project_write();
drop trigger if exists project_billing_period_state on public.projects;
drop function if exists public.maintain_project_billing_period();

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

drop function if exists public.resume_project(uuid);
drop function if exists public.pause_project(uuid);
drop function if exists public.billing_projects();
drop function if exists public.billing_current_month();
drop function if exists public._billing_month_total(uuid,date);
drop function if exists public.billing_account_status();

drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects for insert to authenticated with check
 (company_id=public.current_user_company_id() and public.current_user_role()='gc');
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated using
 (company_id=public.current_user_company_id() and public.current_user_role()='gc') with check
 (company_id=public.current_user_company_id() and public.current_user_role()='gc');
drop policy if exists project_access_write on public.project_access;
create policy project_access_write on public.project_access for all to authenticated using
 (public.current_user_role()='gc' and exists(select 1 from public.projects p where p.id=project_id and p.company_id=public.current_user_company_id()))
 with check (public.current_user_role()='gc' and exists(select 1 from public.projects p where p.id=project_id and p.company_id=public.current_user_company_id()));
drop policy if exists stages_write on public.project_stages;
create policy stages_write on public.project_stages for all to authenticated using
 (public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman')) with check
 (public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman'));
drop policy if exists stage_history_insert on public.stage_history;
create policy stage_history_insert on public.stage_history for insert to authenticated with check
 (changed_by=auth.uid() and exists(select 1 from public.project_stages s where s.id=project_stage_id and public.has_project_access(s.project_id)));
drop policy if exists photos_insert on public.photos;
create policy photos_insert on public.photos for insert to authenticated with check
 (uploaded_by=auth.uid() and public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman','worker'));
drop policy if exists photos_delete on public.photos;
create policy photos_delete on public.photos for delete to authenticated using
 (public.current_user_role()='gc' or uploaded_by=auth.uid());
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated with check
 (created_by=auth.uid() and public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman'));
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated using
 (public.has_project_access(project_id) and (public.current_user_role() in ('gc','foreman') or assigned_to=auth.uid())) with check
 (public.has_project_access(project_id));
drop policy if exists issues_insert on public.issues;
create policy issues_insert on public.issues for insert to authenticated with check
 (created_by=auth.uid() and public.has_project_access(project_id));
drop policy if exists issues_update on public.issues;
create policy issues_update on public.issues for update to authenticated using
 (public.has_project_access(project_id) and public.current_user_role() in ('gc','foreman')) with check
 (public.has_project_access(project_id));
drop policy if exists project_photos_insert on storage.objects;
create policy project_photos_insert on storage.objects for insert to authenticated with check
 (bucket_id='project-photos' and array_length(storage.foldername(name),1)>=2
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.current_user_role() in ('gc','foreman','worker')
  and public.has_project_access(((storage.foldername(name))[1])::uuid));
drop policy if exists project_photos_select on storage.objects;
create policy project_photos_select on storage.objects for select to authenticated using
 (bucket_id='project-photos' and (
   case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     then public.has_project_access(((storage.foldername(name))[1])::uuid) else false end
   or exists(select 1 from public.photos ph where ph.storage_path=name and public.has_project_access(ph.project_id))));

drop function if exists public.company_storage_used(uuid);
drop function if exists public.current_company_can_write();
drop function if exists public.company_can_write(uuid);
drop table if exists public.project_billing_periods;
alter table public.companies drop column if exists payment_status;
alter table public.companies drop column if exists trial_ends_at;
revoke select (id,name) on public.companies from authenticated;
grant select on public.companies to authenticated;
notify pgrst,'reload schema';
