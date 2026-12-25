-- Prerequisite: preceding numbered migration. No persistent changes.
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

create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions,storage;
select plan(7);
insert into public.companies(id,name,payment_status,trial_ends_at) values
 ('ec000000-0000-4000-8000-000000000001','QA A','active',now()+interval '10 days'),('ec000000-0000-4000-8000-000000000002','QA B','active',now()+interval '10 days');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('ec000000-0000-4000-8000-000000000003','owner@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000004','foreman@qa-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000005','worker@qa-r1.test',now(),'{}','{}'),('ec000000-0000-4000-8000-000000000006','owner@other-r1.test',now(),'{}','{}'),
 ('ec000000-0000-4000-8000-000000000008','unverified@qa-r1.test',null,'{}','{}'),('ec000000-0000-4000-8000-000000000009','new@qa-r1.test',now(),'{}','{}');
insert into public.profiles(id,company_id,role,full_name) values
 ('ec000000-0000-4000-8000-000000000003','ec000000-0000-4000-8000-000000000001','gc','Owner'),('ec000000-0000-4000-8000-000000000004','ec000000-0000-4000-8000-000000000001','foreman','Foreman'),('ec000000-0000-4000-8000-000000000005','ec000000-0000-4000-8000-000000000001','worker','Worker'),('ec000000-0000-4000-8000-000000000006','ec000000-0000-4000-8000-000000000002','gc','Other');
insert into public.projects(id,company_id,name,budget) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000001','Project A',1234),('ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000002','Project B',9999);
insert into public.project_access(project_id,user_id) values ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000004'),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000005');
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010',id,80 from public.stage_templates order by sort_order limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000010',id,99 from public.stage_templates order by sort_order offset 1 limit 1;
insert into public.project_stages(id,project_id,stage_template_id,progress_percent)
 select 'ec000000-0000-4000-8000-000000000014','ec000000-0000-4000-8000-000000000011',id,0 from public.stage_templates order by sort_order limit 1;
insert into public.worker_links(id,project_id,created_by,display_name,token_hash,expires_at) values
 ('ec000000-0000-4000-8000-000000000015','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Mart',encode(digest('qa-worker','sha256'),'hex'),now()+interval '10 days'),
 ('ec000000-0000-4000-8000-000000000016','ec000000-0000-4000-8000-000000000011','ec000000-0000-4000-8000-000000000006','Other worker',encode(digest('qa-other','sha256'),'hex'),now()+interval '10 days');
insert into public.client_links(id,project_id,created_by,display_name,token_hash,expires_at)
 values('ec000000-0000-4000-8000-000000000017','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000003','Client link',encode(digest('qa-client','sha256'),'hex'),now()+interval '10 days');
insert into public.project_stage_client_visibility(project_id,project_stage_id,visible,photos_visible) values
 ('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012',true,true),('ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013',false,false);
insert into public.stage_reports(id,project_id,project_stage_id,worker_link_id,old_percent,new_percent,claimed_percent,
 previous_confirmed_percent,confirmed_percent,status,created_at,reviewed_at,taken_at) values
 ('ec000000-0000-4000-8000-000000000018','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',0,40,40,0,40,'confirmed',now()-interval '4 days',now(),now()-interval '4 days'),
 ('ec000000-0000-4000-8000-000000000019','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',40,60,60,40,60,'confirmed',now()-interval '2 days',now()-interval '2 days',now()-interval '2 days'),
 ('ec000000-0000-4000-8000-000000000020','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',60,80,80,60,80,'accepted',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000021','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000015',80,20,20,60,60,'pending',now(),null,now()),
 ('ec000000-0000-4000-8000-000000000022','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000013','ec000000-0000-4000-8000-000000000015',0,99,99,0,99,'confirmed',now(),now(),now());
insert into public.photos(id,project_id,project_stage_id,storage_path,report_id)
 values('ec000000-0000-4000-8000-000000000023','ec000000-0000-4000-8000-000000000010','ec000000-0000-4000-8000-000000000012','ec000000-0000-4000-8000-000000000010'::text||'/qa.jpg','ec000000-0000-4000-8000-000000000019');
insert into public.tasks(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal task');
insert into public.issues(project_id,title) values('ec000000-0000-4000-8000-000000000010','Internal issue');

select is(public.trial_end_tallinn('2027-03-01 10:00+02'),'2027-03-30 23:59:59+03'::timestamptz,'spring DST trial end');
select is(public.trial_end_tallinn('2027-10-02 10:00+03'),'2027-10-31 23:59:59+02'::timestamptz,'autumn DST trial end');
update public.companies set payment_status='canceled',trial_ends_at=now()+interval '20 days' where id='ec000000-0000-4000-8000-000000000001';
select is(public.company_can_write('ec000000-0000-4000-8000-000000000001'),false,'canceled is read-only during trial');
update public.companies set payment_status='past_due' where id='ec000000-0000-4000-8000-000000000001';
select is(public.company_can_write('ec000000-0000-4000-8000-000000000001'),false,'past due is read-only during trial');
update public.companies set payment_status='active' where id='ec000000-0000-4000-8000-000000000001';
update public.project_billing_periods set started_at='2027-01-01',ended_at=null where project_id='ec000000-0000-4000-8000-000000000010';
select is((public._billing_month_total('ec000000-0000-4000-8000-000000000001','2027-02-28')->>'amount')::numeric,29::numeric,'28-day month costs 29');
select is((public._billing_month_total('ec000000-0000-4000-8000-000000000001','2027-04-30')->>'amount')::numeric,29::numeric,'30-day month costs 29');
select is((public._billing_month_total('ec000000-0000-4000-8000-000000000001','2027-01-31')->>'amount')::numeric,29::numeric,'31-day month costs 29');

reset role;
select * from finish();

rollback;
