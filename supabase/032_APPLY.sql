-- 032: run after the preceding migration. Atomic and idempotent. No seed execution.
begin;
-- Public client links never expose internal review notes or codes.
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
    'overall_confirmed_percent',(select round(sum(ps.weight::numeric*latest.confirmed_percent)/nullif(sum(ps.weight),0))::integer
      from public.project_stages ps
      join public.project_stage_client_visibility vis on vis.project_stage_id=ps.id and vis.project_id=p.id and vis.visible
      join lateral (select r.confirmed_percent from public.stage_reports r
        where r.project_stage_id=ps.id and r.project_id=p.id and r.status='confirmed'
        order by r.created_at desc,r.id desc limit 1) latest on true),
    'last_confirmed_at',(select max(sr.created_at) from public.stage_reports sr
      join public.project_stage_client_visibility vis on vis.project_stage_id=sr.project_stage_id and vis.project_id=p.id and vis.visible
      where sr.project_id=p.id and sr.status='confirmed'),
    'stages',coalesce((select jsonb_agg(jsonb_build_object(
      'stage_id',ps.id,'name',coalesce(ps.custom_name,st.name),'confirmed_percent',sr.confirmed_percent,'updated_at',sr.created_at,
      'photos',case when visibility.photos_visible then coalesce((
        select jsonb_agg(jsonb_build_object('path',ph.storage_path,'taken_at',sr.taken_at)) from public.photos ph
        where ph.report_id=sr.id and ph.project_id=p.id
          and split_part(ph.storage_path,'/',1)=p.id::text and ph.storage_path !~ '(^|/)\.\.(/|$)'
      ),'[]'::jsonb) else '[]'::jsonb end
    ) order by coalesce(st.sort_order,ps.custom_sort_order),ps.id)
    from public.project_stages ps left join public.stage_templates st on st.id=ps.stage_template_id
    join public.project_stage_client_visibility visibility on visibility.project_id=p.id
      and visibility.project_stage_id=ps.id and visibility.visible
    join lateral (select report.confirmed_percent,report.created_at,report.taken_at,report.id from public.stage_reports report
      where report.project_stage_id=ps.id and report.project_id=p.id and report.status='confirmed'
      order by report.created_at desc,report.id desc limit 1) sr on true),'[]'::jsonb)
  ) into v_result from public.projects p where p.id=v_project_id;
  return v_result;
end $$;

notify pgrst,'reload schema';

commit;
