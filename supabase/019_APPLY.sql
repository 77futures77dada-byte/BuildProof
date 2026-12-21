-- Apply after the preceding numbered migration.
begin;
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
    'project_status',v_project.status,'company_can_write',public.company_can_write(v_project.company_id),
    'company_read_only',not public.company_can_write(v_project.company_id),
    'expires_at',v_link.expires_at,'worker_name',v_link.display_name,'stages',v_stages);
end $$;

-- C5/C15: keep billing_guard_stage_reports strict. Link revocation/last_used_at
-- exceptions in migration 013 remain in force. No report mutation exemption.

notify pgrst,'reload schema';

commit;
