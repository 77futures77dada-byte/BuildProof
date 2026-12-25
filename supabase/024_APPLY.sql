-- Apply after the preceding numbered migration.
begin;
-- C6: explicit decreases apply; stale reports without a reason cannot roll a stage back.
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
  if not public.company_can_write((select company_id from public.projects where id=v_report.project_id)) then raise exception 'company_read_only'; end if;
  if v_project_status='paused' then raise exception 'project_paused'; end if;
  if p_confirm then
    if v_report.new_percent<v_stage_percent and v_report.decrease_reason is null then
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

notify pgrst,'reload schema';

commit;
