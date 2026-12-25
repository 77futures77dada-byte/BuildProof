-- Apply after the preceding numbered migration.
begin;
-- C11/C13: Tallinn calendar-day trial, day of creation = day 1.
create or replace function public.trial_end_tallinn(p_started_at timestamptz)
returns timestamptz language sql immutable set search_path=public as $$
 select (((p_started_at at time zone 'Europe/Tallinn')::date+29)+time '23:59:59') at time zone 'Europe/Tallinn'
$$;
alter table public.companies alter column trial_ends_at set default public.trial_end_tallinn(now());
create or replace function public.protect_company_billing_columns()
returns trigger language plpgsql set search_path=public as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op='INSERT' then
      new.payment_status:='trial'; new.trial_ends_at:=public.trial_end_tallinn(now());
    else
      new.payment_status:=old.payment_status; new.trial_ends_at:=old.trial_ends_at;
    end if;
  end if;
  return new;
end $$;

create or replace function public.company_can_write(p_company_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.companies where id=p_company_id and
   (payment_status='active' or (payment_status='trial' and trial_ends_at>now())))
$$;
create or replace function public._billing_month_total(p_company_id uuid,p_as_of_date date)
returns jsonb language sql stable security definer set search_path=public as $$
  with days as (
    select d::date bill_day from generate_series(date_trunc('month',p_as_of_date)::date,p_as_of_date,interval '1 day') d
  ), active_days as (
    select p.id project_id,p.name,p.status,d.bill_day
    from public.projects p cross join days d
    where p.company_id=p_company_id and exists(
      select 1 from public.project_billing_periods bp where bp.project_id=p.id
        and bp.started_at<((d.bill_day+interval '1 day') at time zone 'Europe/Tallinn')
        and coalesce(bp.ended_at,((d.bill_day+interval '1 day') at time zone 'Europe/Tallinn'))>
          (d.bill_day::timestamp at time zone 'Europe/Tallinn'))
  ), lines as (
    select project_id,name,status,count(*)::integer active_days,
      (count(*)::numeric*29/extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day'))) raw_amount from active_days group by project_id,name,status
  ), daily as (
    select bill_day,count(*)::integer object_count from active_days group by bill_day
  ), daily_amount as (
    select coalesce(sum(case when object_count>=4 then least(object_count::numeric*29/extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day')),99::numeric/extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day')))
      else object_count::numeric*29/extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day')) end),0) amount from daily
  ), totals as (
    select (select coalesce(sum(raw_amount),0) from lines) raw_total,
      least((select amount from daily_amount),99::numeric*
        (extract(day from p_as_of_date)::integer)/
        extract(day from (date_trunc('month',p_as_of_date)+interval '1 month - 1 day'))) amount
  )
  select jsonb_build_object('as_of_date',p_as_of_date,'currency','EUR','vat','extra',
    'raw_amount',round(t.raw_total,2),'amount',round(t.amount,2),
    'cap_applied',t.amount<t.raw_total,
    'objects',coalesce((select jsonb_agg(jsonb_build_object('project_id',l.project_id,'name',l.name,
      'status',l.status,'active_days',l.active_days,'raw_amount',round(l.raw_amount,2),
      'amount',round(case when t.raw_total=0 then 0 else l.raw_amount*t.amount/t.raw_total end,2)) order by l.name)
      from lines l),'[]'::jsonb)) from totals t
$$;

create or replace function public.billing_account_status()
returns jsonb language plpgsql stable security definer set search_path=public,storage as $$
declare v_company uuid; v_ends timestamptz; v_payment text; v_state text; v_days integer;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'gc' then raise exception 'forbidden'; end if;
  v_company:=public.current_user_company_id();
  select c.trial_ends_at,c.payment_status into v_ends,v_payment from public.companies c where c.id=v_company;
  if not found then raise exception 'forbidden'; end if;
  v_state:=case when v_payment='active' then 'active' when v_payment='trial' and v_ends>now() then 'trial' else 'read_only' end;
  v_days:=case when v_state='trial' then greatest(0,(v_ends at time zone 'Europe/Tallinn')::date-(now() at time zone 'Europe/Tallinn')::date+1) else 0 end;
  return jsonb_build_object('status',v_state,'days_remaining',v_days,'trial_ends_at',v_ends,
    'payment_status',v_payment,'object_limit',10,'storage_limit_bytes',50::bigint*1024*1024*1024,
    'storage_used_bytes',public.company_storage_used(v_company));
end $$;

notify pgrst,'reload schema';

commit;
