-- 033: run after the preceding migration. Atomic and idempotent. No seed execution.
begin;
-- Keep the role boundary explicit even if project access changes later.
drop policy if exists issues_insert on public.issues;
create policy issues_insert on public.issues for insert to authenticated with check (
  created_by=auth.uid()
  and public.current_user_role() in ('gc','foreman','worker')
  and public.has_project_access(project_id)
  and public.current_company_can_write()
);
notify pgrst,'reload schema';

commit;
