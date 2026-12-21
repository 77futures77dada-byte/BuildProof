-- Apply after the preceding numbered migration.
begin;
-- C1: client accounts are retired; existing rows are quarantined, never promoted/deleted.
create or replace function public.has_project_access(p_project_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and public.current_user_role() in ('gc','foreman','worker')
    and exists(select 1 from public.projects p where p.id=p_project_id
      and p.company_id=public.current_user_company_id()
      and (public.current_user_role()='gc' or exists(select 1 from public.project_access a
        where a.project_id=p.id and a.user_id=auth.uid())))
$$;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using
 (public.current_user_role() in ('gc','foreman','worker') and (id=auth.uid() or company_id=public.current_user_company_id()));
drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select to authenticated using
 (public.current_user_role() in ('gc','foreman','worker') and id=public.current_user_company_id());
create or replace function public.reject_client_role()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.role='client' then raise exception 'invalid_role'; end if;
  return new;
end $$;
drop trigger if exists profiles_reject_client_role on public.profiles;
create trigger profiles_reject_client_role before insert or update of role on public.profiles
  for each row execute function public.reject_client_role();
-- Column grants apply to every JWT role, including gc. Owners use the scoped RPC below.
revoke select on public.projects from authenticated,anon;
do $$ declare cols text; begin
  select string_agg(quote_ident(column_name),',') into cols from information_schema.columns
    where table_schema='public' and table_name='projects' and column_name<>'budget';
  execute 'grant select ('||cols||') on public.projects to authenticated';
end $$;
revoke select(budget) on public.projects from authenticated,anon;
create or replace function public.project_budget(p_project_id uuid)
returns numeric language plpgsql stable security definer set search_path=public as $$
begin
  if public.current_user_role() is distinct from 'gc' or not public.has_project_access(p_project_id) then
    raise exception 'forbidden';
  end if;
  return (select budget from public.projects where id=p_project_id);
end $$;
revoke all on function public.project_budget(uuid) from public,anon;
grant execute on function public.project_budget(uuid) to authenticated;
notify pgrst,'reload schema';

create or replace function public.current_user_company_id()
returns uuid language plpgsql stable security definer set search_path=public as $$
declare v_company_id uuid; v_email text:=lower(coalesce(auth.jwt()->>'email',''));
begin
  if public.current_user_role() is distinct from 'gc' and public.current_user_role() is distinct from 'foreman' and public.current_user_role() is distinct from 'worker' then return null; end if;
  select p.company_id into v_company_id from public.profiles p where p.id=auth.uid();
  if v_company_id is null or lower(split_part(v_email,'@',2)) is distinct from public.company_email_domain(v_company_id) then
    return null;
  end if;
  return v_company_id;
end $$;

commit;
