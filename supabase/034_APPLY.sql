-- 034: run after the preceding migration. Atomic and idempotent. No seed execution.
begin;
-- Definition only: applying this migration never reseeds a company or rotates a link.
create or replace function public.prepare_demo_reseed(p_company_id uuid)
returns uuid[] language plpgsql security definer set search_path=public as $$
declare v_visible uuid[]; v_projects uuid[];
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.company_id=p_company_id and p.role='gc' and
      (p_company_id,u.email) in (
        ('a1500000-0000-4000-8000-000000000001'::uuid,'demo-ru@demo.buildproof.test'),
        ('a1500000-0000-4000-8000-000000000002'::uuid,'demo-et@demo.buildproof.test'),
        ('a1500000-0000-4000-8000-000000000003'::uuid,'demo-en@demo.buildproof.test')
      )
  ) then raise exception 'not_demo_company'; end if;
  perform pg_advisory_xact_lock(hashtextextended('demo-reseed:'||p_company_id::text,0));
  select coalesce(array_agg(id),'{}'::uuid[]) into v_projects from public.projects where company_id=p_company_id;
  select coalesce(array_agg(project_stage_id),'{}'::uuid[]) into v_visible
    from public.project_stage_client_visibility where project_id=any(v_projects) and visible;
  -- Keep the published stages, their history and photo references byte-for-byte.
  -- Removing a link only clears its nullable FK on retained reports.
  delete from public.stage_history where project_stage_id in
    (select id from public.project_stages where project_id=any(v_projects) and not id=any(v_visible));
  delete from public.photos where project_id=any(v_projects)
    and (project_stage_id is null or not project_stage_id=any(v_visible));
  delete from public.worker_report_upload_reservations where worker_link_id in
    (select id from public.worker_links where project_id=any(v_projects));
  delete from public.stage_reports where project_id=any(v_projects) and not project_stage_id=any(v_visible);
  delete from public.worker_links where project_id=any(v_projects);
  delete from public.client_links where project_id=any(v_projects);
  return v_visible;
end $$;
revoke all on function public.prepare_demo_reseed(uuid) from public,anon,authenticated;
grant execute on function public.prepare_demo_reseed(uuid) to service_role;
notify pgrst,'reload schema';

commit;
