-- Apply after the preceding numbered migration.
begin;
-- C2: manually provision Auth user + company + profile. No self-service company creation.
create or replace function public.create_company_and_profile(
 p_company_name text,p_full_name text default null,p_locale text default 'et'
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_company uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
    raise exception 'email_not_confirmed';
  end if;
  select company_id into v_company from public.profiles where id=auth.uid() and role in ('gc','foreman','worker');
  if v_company is null then raise exception 'registration_closed'; end if;
  perform public.assert_company_email(v_company,(select email from auth.users where id=auth.uid()));
  return v_company;
end $$;
-- Block the direct INSERT route as well as RPC onboarding.
revoke insert on public.companies,public.profiles from authenticated,anon;
revoke all on function public.create_company_and_profile(text,text,text) from public,anon;
grant execute on function public.create_company_and_profile(text,text,text) to authenticated;
notify pgrst,'reload schema';

commit;
