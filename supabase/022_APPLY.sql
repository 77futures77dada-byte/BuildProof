-- Apply after the preceding numbered migration.
begin;
-- C14: no anonymous table privileges; the service API is the only public entry.
create table if not exists public.access_requests (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 name text not null check(length(name) between 1 and 80), company text not null check(length(company)<=120),
 phone text, email text, objects_bucket text check(objects_bucket in ('1','2-3','4-10','10+')),
 locale text not null check(locale in ('et','ru','en')), user_agent text,
 ip_hash text not null, status text not null default 'new' check(status in ('new','contacted','accepted','rejected')),
 check(nullif(phone,'') is not null or nullif(email,'') is not null)
);
create index if not exists access_requests_ip_created on public.access_requests(ip_hash,created_at);
create index if not exists access_requests_email_created on public.access_requests(email,created_at);
alter table public.access_requests enable row level security;
revoke all on public.access_requests from public,anon,authenticated;
grant select,insert,update on public.access_requests to service_role;
create or replace function public.submit_access_request(
 p_name text,p_company text,p_phone text,p_email text,p_objects_bucket text,p_locale text,p_user_agent text,p_ip_hash text
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'forbidden'; end if;
  p_name:=btrim(p_name); p_company:=coalesce(btrim(p_company),''); p_phone:=nullif(btrim(p_phone),''); p_email:=nullif(lower(btrim(p_email)),'');
  if p_name is null or length(p_name) not between 1 and 80 or length(p_company)>120
    or (p_phone is null and p_email is null) or length(p_phone)>40 or length(p_email)>254
    or (p_email is not null and p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
    or p_objects_bucket not in ('1','2-3','4-10','10+')
    or p_locale is null or p_locale not in ('et','ru','en') or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid';
  end if;
  -- Fixed lock order prevents races across instances and deadlocks between email/IP quotas.
  perform pg_advisory_xact_lock(hashtextextended('access-ip:'||p_ip_hash,0));
  if p_email is not null then perform pg_advisory_xact_lock(hashtextextended('access-email:'||p_email,0)); end if;
  if (select count(*) from public.access_requests where ip_hash=p_ip_hash and created_at>now()-interval '1 hour')>=5
    or (p_email is not null and (select count(*) from public.access_requests where email=p_email and created_at>now()-interval '1 hour')>=3) then
    raise exception 'rate_limited';
  end if;
  insert into public.access_requests(name,company,phone,email,objects_bucket,locale,user_agent,ip_hash)
    values(p_name,p_company,p_phone,p_email,p_objects_bucket,p_locale,left(p_user_agent,500),p_ip_hash) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.submit_access_request(text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_access_request(text,text,text,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';

commit;
