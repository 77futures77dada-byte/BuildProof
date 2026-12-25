-- Apply after the preceding numbered migration.
begin;
-- C8: explicit responsible owner. Never guess an owner by UUID ordering.
alter table public.companies add column if not exists contact_phone text;
alter table public.companies add column if not exists contact_email text;
alter table public.projects add column if not exists responsible_gc_id uuid references public.profiles(id);
grant select(responsible_gc_id) on public.projects to authenticated;
create or replace function public.set_project_responsible_gc()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' and new.responsible_gc_id is null and exists(
    select 1 from public.profiles where id=auth.uid() and role='gc' and company_id=new.company_id
  ) then new.responsible_gc_id:=auth.uid(); end if;
  if new.responsible_gc_id is not null and not exists(select 1 from public.profiles
    where id=new.responsible_gc_id and role='gc' and company_id=new.company_id) then
    raise exception 'invalid_responsible_gc';
  end if;
  return new;
end $$;
drop trigger if exists projects_responsible_gc on public.projects;
create trigger projects_responsible_gc before insert or update on public.projects
  for each row execute function public.set_project_responsible_gc();
-- Historical creator data did not exist. Company contact remains available until an owner is assigned.
create or replace function public.set_contractor_contact(p_phone text,p_email text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  if not public.current_company_can_write() then raise exception 'company_read_only'; end if;
  if length(coalesce(p_phone,''))>40 or length(coalesce(p_email,''))>254
    or (nullif(btrim(p_email),'') is not null and p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'invalid_contact';
  end if;
  update public.companies set contact_phone=nullif(btrim(p_phone),''),contact_email=nullif(btrim(p_email),'')
    where id=public.current_user_company_id();
end $$;
revoke all on function public.set_contractor_contact(text,text) from public,anon;
grant execute on function public.set_contractor_contact(text,text) to authenticated;
notify pgrst,'reload schema';

commit;
