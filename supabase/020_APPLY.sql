-- Apply after the preceding numbered migration.
begin;
-- C3: optional helper, never seeds live data during migration application.
create or replace function public.seed_demo_pending_reports(p_company_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_project uuid; v_link uuid; v_stage record; v_report uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.company_id=p_company_id and p.role='gc' and u.email in
      ('demo-et@demo.buildproof.test','demo-ru@demo.buildproof.test','demo-en@demo.buildproof.test')
    and p_company_id in ('a1500000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000003')) then
    raise exception 'not_demo_company';
  end if;
  select wl.project_id,wl.id into v_project,v_link from public.worker_links wl
    join public.projects p on p.id=wl.project_id where p.company_id=p_company_id and wl.revoked_at is null and wl.expires_at>now() order by wl.created_at limit 1;
  if v_link is null then raise exception 'demo_link_required'; end if;
  for v_stage in select ps.id,ps.progress_percent,st.sort_order from public.project_stages ps
    join public.stage_templates st on st.id=ps.stage_template_id
    where ps.project_id=v_project and st.sort_order in (1,2)
  loop
    if not exists(select 1 from public.stage_reports where project_stage_id=v_stage.id and status='pending' and worker_link_id=v_link) then
      insert into public.stage_reports(project_stage_id,project_id,worker_link_id,old_percent,new_percent,
        claimed_percent,previous_confirmed_percent,confirmed_percent,status,taken_at,device_time)
      values(v_stage.id,v_project,v_link,v_stage.progress_percent,95,95,v_stage.progress_percent,
        v_stage.progress_percent,'pending',now(),now()) returning id into v_report;
      insert into public.photos(project_id,project_stage_id,storage_path,report_id)
        values(v_project,v_stage.id,v_project::text||'/demo-placeholder/review-'||v_stage.sort_order||'.jpg',v_report);
    end if;
  end loop;
end $$;
revoke all on function public.seed_demo_pending_reports(uuid) from public,anon,authenticated;
grant execute on function public.seed_demo_pending_reports(uuid) to service_role;

notify pgrst,'reload schema';

commit;
