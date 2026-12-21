-- Apply after the preceding numbered migration.
begin;
-- C10: complete JSON plus flat CSV author names; no automatic deletion after trial.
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
      'stages',coalesce((select jsonb_agg(to_jsonb(ps)||jsonb_build_object('stage_name',st.name) order by st.sort_order)
        from public.project_stages ps join public.stage_templates st on st.id=ps.stage_template_id where ps.project_id=p.id),'[]'::jsonb),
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

notify pgrst,'reload schema';

commit;
