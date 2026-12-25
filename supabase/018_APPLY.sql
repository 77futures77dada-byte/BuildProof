-- Apply after the preceding numbered migration.
begin;
-- C4: names only; link tokens/hashes and link management remain private.
create or replace function public.review_queue_link_names(p_project_ids uuid[])
returns table(id uuid,display_name text) language sql stable security definer set search_path=public as $$
  select wl.id,wl.display_name from public.worker_links wl
  where wl.project_id=any(p_project_ids) and public.current_user_role() in ('gc','foreman')
    and public.has_project_access(wl.project_id)
$$;
revoke all on function public.review_queue_link_names(uuid[]) from public,anon;
grant execute on function public.review_queue_link_names(uuid[]) to authenticated;
notify pgrst,'reload schema';

commit;
